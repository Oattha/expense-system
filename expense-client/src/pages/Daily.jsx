import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import api from '../api/axios';
import { ChevronLeft, ChevronRight, CalendarDays, TrendingUp, TrendingDown, Inbox, ArrowRightLeft } from 'lucide-react';
import { BarChart, Bar, XAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { useFontSize } from '../contexts/FontSizeContext';

// วันที่แบบ YYYY-MM-DD ตามเวลาเครื่อง (ไม่ใช้ toISOString เพราะจะเลื่อนเป็นเวลา UTC)
const toDateStr = (d) => {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
};

const shiftDate = (dateStr, days) => {
    const [y, m, d] = dateStr.split('-').map(Number);
    return toDateStr(new Date(y, m - 1, d + days));
};

const thaiDate = (dateStr) => {
    const [y, m, d] = dateStr.split('-').map(Number);
    return new Date(y, m - 1, d).toLocaleDateString('th-TH', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
};

const baht = (n) => `฿${Number(n || 0).toLocaleString()}`;

const Daily = () => {
    const navigate = useNavigate();
    const { getCls } = useFontSize();
    const [searchParams, setSearchParams] = useSearchParams();
    const today = toDateStr(new Date());
    const selectedDate = searchParams.get('date') || today;

    const [day, setDay] = useState({ income: 0, expense: 0, net: 0, transactions: [] });
    const [cycle, setCycle] = useState({ days: [], total_income: 0, total_expense: 0, start_date: '', end_date: '' });
    const [accounts, setAccounts] = useState([]);
    const [loading, setLoading] = useState(true);

    const selectDate = (d) => setSearchParams({ date: d > today ? today : d }, { replace: true });

    useEffect(() => {
        api.get('/accounts').then(res => setAccounts(res.data || [])).catch(() => {});
    }, []);

    useEffect(() => {
        const load = async () => {
            setLoading(true);
            try {
                const [dayRes, cycleRes] = await Promise.all([
                    api.get(`/stats/day?date=${selectedDate}`),
                    api.get(`/stats/daily?date=${selectedDate}`),
                ]);
                setDay(dayRes.data);
                setCycle(cycleRes.data);
            } catch (err) {
                console.error('Fetch daily error:', err);
            } finally {
                setLoading(false);
            }
        };
        load();
    }, [selectedDate]);

    const accountName = (id) => accounts.find(a => a.id === id)?.name || '';
    const chartData = cycle.days.map(d => ({ ...d, label: Number(d.date.slice(8)) }));
    const activeDays = [...cycle.days].filter(d => d.income || d.expense).reverse();

    return (
        <div className="min-h-screen bg-[#FDFDFD] pb-10 text-[#444] font-kanit">
            <header className="bg-white px-6 py-4 border-b flex items-center gap-4 sticky top-0 z-20 shadow-sm">
                <button onClick={() => navigate('/dashboard')} className="text-gray-500 hover:text-indigo-600 transition-colors">
                    <ChevronLeft size={22} />
                </button>
                <h1 className="font-bold text-gray-700 tracking-tight">รายรับ-รายจ่ายรายวัน</h1>
            </header>

            <div className="p-5 space-y-5">
                {/* เลือกวัน */}
                <div className="flex items-center gap-2">
                    <button onClick={() => selectDate(shiftDate(selectedDate, -1))} className="p-2 rounded-xl bg-white border border-gray-100 shadow-sm text-gray-500 active:bg-gray-50">
                        <ChevronLeft size={16} />
                    </button>
                    <label className="flex-1 flex items-center gap-2 bg-white px-3 py-2 rounded-xl border border-gray-100 shadow-sm">
                        <CalendarDays size={14} className="text-indigo-500" />
                        <input
                            type="date"
                            value={selectedDate}
                            max={today}
                            onChange={(e) => e.target.value && selectDate(e.target.value)}
                            className={`w-full bg-transparent font-bold text-gray-600 outline-none ${getCls('sub')}`}
                        />
                    </label>
                    <button
                        onClick={() => selectDate(shiftDate(selectedDate, 1))}
                        disabled={selectedDate >= today}
                        className="p-2 rounded-xl bg-white border border-gray-100 shadow-sm text-gray-500 active:bg-gray-50 disabled:opacity-30"
                    >
                        <ChevronRight size={16} />
                    </button>
                </div>
                <p className={`text-center font-bold text-gray-400 ${getCls('sub')}`}>
                    {thaiDate(selectedDate)}{selectedDate === today ? ' (วันนี้)' : ''}
                </p>

                {/* สรุปวันนั้น */}
                <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="bg-white p-3 rounded-2xl border border-gray-100 shadow-sm">
                        <p className={`font-bold text-gray-400 ${getCls('sub')}`}>รายรับ</p>
                        <p className={`font-black text-green-500 flex items-center justify-center gap-1 ${getCls('normal')}`}>
                            <TrendingUp size={12} />{baht(day.income)}
                        </p>
                    </div>
                    <div className="bg-white p-3 rounded-2xl border border-gray-100 shadow-sm">
                        <p className={`font-bold text-gray-400 ${getCls('sub')}`}>รายจ่าย</p>
                        <p className={`font-black text-red-500 flex items-center justify-center gap-1 ${getCls('normal')}`}>
                            <TrendingDown size={12} />{baht(day.expense)}
                        </p>
                    </div>
                    <div className="bg-white p-3 rounded-2xl border border-gray-100 shadow-sm">
                        <p className={`font-bold text-gray-400 ${getCls('sub')}`}>สุทธิ</p>
                        <p className={`font-black ${day.net < 0 ? 'text-red-500' : 'text-indigo-600'} ${getCls('normal')}`}>
                            {baht(day.net)}
                        </p>
                    </div>
                </div>

                {/* รายการของวันนั้น */}
                <div className="bg-white p-4 rounded-2xl border border-gray-100 shadow-sm">
                    <h3 className={`font-black text-gray-400 uppercase tracking-widest mb-3 ${getCls('sub')}`}>รายการของวันนี้</h3>
                    {loading ? (
                        <p className={`text-center text-gray-300 py-4 ${getCls('sub')}`}>กำลังโหลด...</p>
                    ) : day.transactions.length === 0 ? (
                        <div className="flex flex-col items-center text-gray-300 py-4">
                            <Inbox size={28} />
                            <p className={`mt-1 ${getCls('sub')}`}>ไม่มีรายการ</p>
                        </div>
                    ) : (
                        <ul className="divide-y divide-gray-50">
                            {day.transactions.map(t => (
                                <li key={t.id} className="flex items-center justify-between py-2">
                                    <div className="min-w-0">
                                        <p className={`font-bold text-gray-600 truncate flex items-center gap-1 ${getCls('normal')}`}>
                                            {t.type === 'transfer' && <ArrowRightLeft size={12} className="text-indigo-500" />}
                                            {t.type === 'transfer' ? 'โอนเงินระหว่างบัญชี' : t.category}
                                        </p>
                                        <p className={`text-gray-400 truncate ${getCls('sub')}`}>
                                            {new Date(t.date).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })}
                                            {' · '}
                                            {t.type === 'transfer'
                                                ? `${accountName(t.account_id)} → ${accountName(t.to_account_id)}`
                                                : accountName(t.account_id)}
                                            {t.note ? ` · ${t.note}` : ''}
                                        </p>
                                    </div>
                                    <p className={`font-black shrink-0 ml-2 ${getCls('normal')} ${t.type === 'expense' ? 'text-red-500' : t.type === 'income' ? 'text-green-500' : 'text-indigo-500'}`}>
                                        {t.type === 'expense' ? '-' : t.type === 'income' ? '+' : ''}{baht(t.amount)}
                                    </p>
                                </li>
                            ))}
                        </ul>
                    )}
                </div>

                {/* ภาพรวมทั้งรอบบิล */}
                <div className="bg-white p-4 rounded-2xl border border-gray-100 shadow-sm">
                    <div className="flex justify-between items-baseline mb-1">
                        <h3 className={`font-black text-gray-400 uppercase tracking-widest ${getCls('sub')}`}>ทั้งรอบบิล</h3>
                        {cycle.start_date && (
                            <p className={`text-gray-400 ${getCls('sub')}`}>{thaiDate(cycle.start_date)} - {thaiDate(cycle.end_date)}</p>
                        )}
                    </div>
                    <p className={`mb-2 ${getCls('sub')}`}>
                        <span className="text-green-500 font-black">รับ {baht(cycle.total_income)}</span>
                        <span className="text-gray-300"> · </span>
                        <span className="text-red-500 font-black">จ่าย {baht(cycle.total_expense)}</span>
                    </p>
                    <div className="h-40">
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={chartData} onClick={(e) => e?.activePayload && selectDate(e.activePayload[0].payload.date)}>
                                <XAxis dataKey="label" tick={{ fontSize: 9 }} interval={2} axisLine={false} tickLine={false} />
                                <Tooltip
                                    formatter={(v, name) => [baht(v), name === 'income' ? 'รายรับ' : 'รายจ่าย']}
                                    labelFormatter={(_, p) => (p?.[0] ? thaiDate(p[0].payload.date) : '')}
                                />
                                <Bar dataKey="income" fill="#22c55e" radius={[3, 3, 0, 0]} />
                                <Bar dataKey="expense" fill="#ef4444" radius={[3, 3, 0, 0]} />
                            </BarChart>
                        </ResponsiveContainer>
                    </div>

                    <ul className="divide-y divide-gray-50 mt-2">
                        {activeDays.map(d => (
                            <li
                                key={d.date}
                                onClick={() => selectDate(d.date)}
                                className={`flex items-center justify-between py-2 px-2 rounded-lg cursor-pointer active:bg-gray-50 ${d.date === selectedDate ? 'bg-indigo-50' : ''}`}
                            >
                                <span className={`font-bold text-gray-500 ${getCls('sub')}`}>{thaiDate(d.date)}</span>
                                <span className={getCls('sub')}>
                                    {d.income > 0 && <span className="text-green-500 font-black">+{baht(d.income)} </span>}
                                    {d.expense > 0 && <span className="text-red-500 font-black">-{baht(d.expense)}</span>}
                                </span>
                            </li>
                        ))}
                        {!loading && activeDays.length === 0 && (
                            <li className={`text-center text-gray-300 py-3 ${getCls('sub')}`}>รอบนี้ยังไม่มีรายรับรายจ่าย</li>
                        )}
                    </ul>
                </div>
            </div>
        </div>
    );
};

export default Daily;
