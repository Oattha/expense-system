package controllers

import (
	"strconv"
	"time"

	"github.com/Oattha/expense-app/common"
	"github.com/Oattha/expense-app/models"
	"github.com/gofiber/fiber/v2"
)

type DailyStat struct {
	Date    string  `json:"date"`    // วันที่ (YYYY-MM-DD)
	Income  float64 `json:"income"`  // รายรับของวันนั้น
	Expense float64 `json:"expense"` // รายจ่ายของวันนั้น
	Net     float64 `json:"net"`     // รายรับ - รายจ่าย
}

type DailyStatsResp struct {
	StartDate    string      `json:"start_date"`    // วันแรกของรอบ
	EndDate      string      `json:"end_date"`      // วันสุดท้ายของรอบ
	TotalIncome  float64     `json:"total_income"`  // รายรับรวมทั้งรอบ
	TotalExpense float64     `json:"total_expense"` // รายจ่ายรวมทั้งรอบ
	Days         []DailyStat `json:"days"`          // ทุกวันในรอบ เรียงจากวันแรก (วันที่ไม่มีรายการได้ 0)
}

// cycleRange คืนช่วงวันของรอบบิล ใช้กติกาเดียวกับ GetSummary
func cycleRange(y, m, cycleDate int) (time.Time, time.Time) {
	if cycleDate == 31 || cycleDate == 1 {
		start := time.Date(y, time.Month(m), 1, 0, 0, 0, 0, time.Local)
		return start, start.AddDate(0, 1, 0)
	}
	start := time.Date(y, time.Month(m-1), cycleDate, 0, 0, 0, 0, time.Local)
	end := time.Date(y, time.Month(m), cycleDate, 0, 0, 0, 0, time.Local)
	return start, end
}

// @Summary Daily income and expense in a billing cycle
// @Tags Dashboard
// @Security ApiKeyAuth
// @Produce json
// @Param date query string false "วันใดก็ได้ในรอบที่ต้องการ (YYYY-MM-DD) ถ้าส่งจะไม่ใช้ year / month"
// @Param year query int false "ปี ค.ศ. (ค่าเริ่มต้น ปีปัจจุบัน)"
// @Param month query int false "เดือน 1-12 (ค่าเริ่มต้น เดือนปัจจุบัน)"
// @Success 200 {object} DailyStatsResp
// @Router /api/stats/daily [get]
func GetDailyStats(c *fiber.Ctx) error {
	uID := c.Locals("user_id").(uint)
	now := time.Now()

	var user models.User
	if err := common.DB.Select("cycle_date").First(&user, uID).Error; err != nil {
		return c.Status(404).JSON(fiber.Map{"error": "ไม่พบผู้ใช้งาน"})
	}
	cycleDate := user.CycleDate
	if cycleDate == 0 {
		cycleDate = 1
	}

	var y, m int
	if dateStr := c.Query("date"); dateStr != "" {
		d, err := time.ParseInLocation("2006-01-02", dateStr, time.Local)
		if err != nil {
			return c.Status(400).JSON(fiber.Map{"error": "date ต้องเป็นรูปแบบ YYYY-MM-DD"})
		}
		y, m = d.Year(), int(d.Month())
		if cycleDate != 1 && cycleDate != 31 && d.Day() >= cycleDate {
			next := time.Date(y, time.Month(m)+1, 1, 0, 0, 0, 0, time.Local)
			y, m = next.Year(), int(next.Month())
		}
	} else {
		var err error
		y, err = strconv.Atoi(c.Query("year", strconv.Itoa(now.Year())))
		if err != nil || y < 2000 || y > 2100 {
			return c.Status(400).JSON(fiber.Map{"error": "year ไม่ถูกต้อง"})
		}
		m, err = strconv.Atoi(c.Query("month", strconv.Itoa(int(now.Month()))))
		if err != nil || m < 1 || m > 12 {
			return c.Status(400).JSON(fiber.Map{"error": "month ต้องเป็น 1-12"})
		}
	}
	start, end := cycleRange(y, m, cycleDate)

	var rows []struct {
		Date   time.Time
		Type   string
		Amount float64
	}
	if err := common.DB.Model(&models.Transaction{}).
		Select("date, type, amount").
		Where("user_id = ? AND type IN ? AND date >= ? AND date < ?", uID, []string{"income", "expense"}, start, end).
		Scan(&rows).Error; err != nil {
		return c.Status(500).JSON(fiber.Map{"error": "ไม่สามารถดึงข้อมูลรายวันได้"})
	}

	resp := DailyStatsResp{
		StartDate: start.Format("2006-01-02"),
		EndDate:   end.AddDate(0, 0, -1).Format("2006-01-02"),
		Days:      make([]DailyStat, 0),
	}
	index := make(map[string]int)
	for d := start; d.Before(end); d = d.AddDate(0, 0, 1) {
		key := d.Format("2006-01-02")
		index[key] = len(resp.Days)
		resp.Days = append(resp.Days, DailyStat{Date: key})
	}

	for _, r := range rows {
		i, ok := index[r.Date.In(time.Local).Format("2006-01-02")]
		if !ok {
			continue
		}
		if r.Type == "income" {
			resp.Days[i].Income += r.Amount
			resp.TotalIncome += r.Amount
		} else {
			resp.Days[i].Expense += r.Amount
			resp.TotalExpense += r.Amount
		}
	}
	for i := range resp.Days {
		resp.Days[i].Net = resp.Days[i].Income - resp.Days[i].Expense
	}

	return c.JSON(resp)
}

type DayDetailResp struct {
	Date         string               `json:"date"`         // วันที่ (YYYY-MM-DD)
	Income       float64              `json:"income"`       // รายรับของวันนั้น
	Expense      float64              `json:"expense"`      // รายจ่ายของวันนั้น
	Net          float64              `json:"net"`          // รายรับ - รายจ่าย
	Transactions []models.Transaction `json:"transactions"` // รายการของวันนั้นทั้งหมด (รวมโอนเงิน) เรียงล่าสุดก่อน
}

// @Summary Income, expense and transactions of one day
// @Tags Dashboard
// @Security ApiKeyAuth
// @Produce json
// @Param date query string false "วันที่ (YYYY-MM-DD) ค่าเริ่มต้น วันนี้"
// @Success 200 {object} DayDetailResp
// @Router /api/stats/day [get]
func GetDayDetail(c *fiber.Ctx) error {
	uID := c.Locals("user_id").(uint)

	dateStr := c.Query("date", time.Now().Format("2006-01-02"))
	day, err := time.ParseInLocation("2006-01-02", dateStr, time.Local)
	if err != nil {
		return c.Status(400).JSON(fiber.Map{"error": "date ต้องเป็นรูปแบบ YYYY-MM-DD"})
	}

	resp := DayDetailResp{Date: day.Format("2006-01-02"), Transactions: make([]models.Transaction, 0)}
	if err := common.DB.
		Where("user_id = ? AND date >= ? AND date < ?", uID, day, day.AddDate(0, 0, 1)).
		Order("date desc, created_at desc").
		Find(&resp.Transactions).Error; err != nil {
		return c.Status(500).JSON(fiber.Map{"error": "ไม่สามารถดึงรายการของวันนี้ได้"})
	}

	for _, t := range resp.Transactions {
		switch t.Type {
		case "income":
			resp.Income += t.Amount
		case "expense":
			resp.Expense += t.Amount
		}
	}
	resp.Net = resp.Income - resp.Expense

	return c.JSON(resp)
}
