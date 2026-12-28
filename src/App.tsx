import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import SignatureModal from './SignatureModal';

const Signer = lazy(() => import('./Signer'));
const ROLES = { HEAD: 'หัวหน้าแผนก', PCQI: 'PCQI' };
const MAX_BATCH = 1000;
const fmtNum = n => Number(n || 0).toLocaleString('en-US');
const STATUS_OPTIONS = [
  { id: 'wait_head', label: 'รอหัวหน้า', active: 'bg-amber-600 text-white border-amber-600 shadow-sm', idle: 'bg-white text-amber-800 border-amber-200 hover:bg-amber-50' },
  { id: 'wait_pcqi', label: 'รอ PCQI', active: 'bg-sky-600 text-white border-sky-600 shadow-sm', idle: 'bg-white text-sky-800 border-sky-200 hover:bg-sky-50' },
  { id: 'completed', label: 'อนุมัติครบ', active: 'bg-emerald-600 text-white border-emerald-600 shadow-sm', idle: 'bg-white text-emerald-800 border-emerald-200 hover:bg-emerald-50' },
  { id: 'rejected', label: 'ไม่อนุมัติ', active: 'bg-rose-600 text-white border-rose-600 shadow-sm', idle: 'bg-white text-rose-700 border-rose-200 hover:bg-rose-50' },
  { id: 'all', label: 'ทั้งหมด', active: 'bg-slate-800 text-white border-slate-800 shadow-sm', idle: 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50' }
];
const MONTHS = [
  ['01', 'ม.ค.'], ['02', 'ก.พ.'], ['03', 'มี.ค.'], ['04', 'เม.ย.'],
  ['05', 'พ.ค.'], ['06', 'มิ.ย.'], ['07', 'ก.ค.'], ['08', 'ส.ค.'],
  ['09', 'ก.ย.'], ['10', 'ต.ค.'], ['11', 'พ.ย.'], ['12', 'ธ.ค.']
];
const MONTH_SHORT = Object.fromEntries(MONTHS);

function getItemYearMonth(item) {
  const m = String(item?.name || '').match(/(?:^|[^0-9])(20\d{2})(0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])(?:[^0-9]|$)/);
  if (m) return { year: m[1], month: m[2] };
  if (item?.modifiedTime) {
    const d = new Date(item.modifiedTime);
    if (!Number.isNaN(d.getTime())) {
      return {
        year: String(d.getFullYear()),
        month: String(d.getMonth() + 1).padStart(2, '0')
      };
    }
  }
  return { year: '', month: '' };
}
const primaryBtn = 'inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-900 hover:bg-blue-950 active:scale-[0.99] text-white font-medium px-4 h-10 text-sm shadow-sm disabled:opacity-50';
const ghostBtn = 'inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-medium px-3 h-10 text-sm disabled:opacity-50';
const dangerBtn = 'inline-flex items-center justify-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-medium px-4 h-10 text-sm shadow-sm disabled:opacity-50';
const fieldCls = 'w-full rounded-xl border border-slate-200 bg-white px-3.5 h-10 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-800/25 focus:border-blue-800';

const FolderIcon = () => (
  <svg className="w-5 h-5 shrink-0 text-amber-500" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M2.25 6.75A2.25 2.25 0 0 1 4.5 4.5h4.379a2.25 2.25 0 0 1 1.59.659l1.06 1.06a.75.75 0 0 0 .531.22H19.5a2.25 2.25 0 0 1 2.25 2.25v9A2.25 2.25 0 0 1 19.5 19.94h-15a2.25 2.25 0 0 1-2.25-2.25v-10.94Z" />
  </svg>
);

const PdfIcon = () => (
  <span className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-rose-50 text-rose-600 border border-rose-100 text-[10px] font-bold tracking-tight shrink-0">
    PDF
  </span>
);

const ChevronRight = () => (
  <svg className="w-4 h-4 shrink-0 text-slate-300" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
    <path fillRule="evenodd" d="M7.22 4.22a.75.75 0 0 1 1.06 0l5.25 5.25a.75.75 0 0 1 0 1.06l-5.25 5.25a.75.75 0 0 1-1.06-1.06L11.94 10 7.22 5.28a.75.75 0 0 1 0-1.06Z" clipRule="evenodd" />
  </svg>
);

const RefreshIcon = ({ spin }) => (
  <svg className={`w-4 h-4 ${spin ? 'animate-spin' : ''}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h5M20 20v-5h-5" />
    <path strokeLinecap="round" strokeLinejoin="round" d="M20.49 9A9 9 0 0 0 5.64 5.64L4 9m16 6-1.64 3.36A9 9 0 0 1 3.51 15" />
  </svg>
);

const SearchIcon = () => (
  <svg className="w-4 h-4 text-slate-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <circle cx="11" cy="11" r="7" />
    <path strokeLinecap="round" d="m20 20-3.5-3.5" />
  </svg>
);

const HomeIcon = () => (
  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5.5v-6.5h-5V21H4a1 1 0 0 1-1-1v-9.5Z" />
  </svg>
);

const DocsIcon = () => (
  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d="M7 3h7l5 5v13a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Z" />
    <path strokeLinecap="round" strokeLinejoin="round" d="M14 3v5h5M9 13h6M9 17h4" />
  </svg>
);

const UserIcon = () => (
  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <circle cx="12" cy="8" r="4" />
    <path strokeLinecap="round" strokeLinejoin="round" d="M4 20c0-3.866 3.582-7 8-7s8 3.134 8 7" />
  </svg>
);

const BatchIcon = () => (
  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d="M8 7V5a2 2 0 0 1 2-2h7l4 4v9a2 2 0 0 1-2 2h-2" />
    <path strokeLinecap="round" strokeLinejoin="round" d="M5 7h7l4 4v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2Z" />
  </svg>
);

const CalendarIcon = () => (
  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <rect x="3" y="5" width="18" height="16" rx="2" />
    <path strokeLinecap="round" d="M8 3v4M16 3v4M3 10h18" />
  </svg>
);

function formatThaiDate(dateStr) {
  if (!dateStr) return '-';
  const d = new Date(`${dateStr}T00:00:00+07:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: 'numeric' });
}

function todayBangkok() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Bangkok', year: 'numeric', month: '2-digit', day: '2-digit'
  }).formatToParts(new Date());
  const y = parts.find(p => p.type === 'year')?.value;
  const m = parts.find(p => p.type === 'month')?.value;
  const d = parts.find(p => p.type === 'day')?.value;
  return y && m && d ? `${y}-${m}-${d}` : '';
}

const PinIcon = ({ filled }) => (
  <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d="M12 17v5M9 3h6l1 7 3 3v2H5v-2l3-3 1-7Z" />
  </svg>
);

const PINS_KEY = 'pinnedDocs';
const userKey = (base: string, username?: string) => (username ? `${base}:${username}` : base);
function loadLocalPins(username?: string) {
  try {
    const raw = localStorage.getItem(userKey(PINS_KEY, username));
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr.filter(it => it && it.id && it.name && it.type !== 'file').slice(0, 30) : [];
  } catch {
    return [];
  }
}

function parseUserSigList(raw) {
  if (!raw) return [];
  const s = String(raw);
  if (s.startsWith('[')) {
    try {
      const arr = JSON.parse(s);
      return Array.isArray(arr) ? arr.filter(x => typeof x === 'string' && x.startsWith('data:image/')).slice(0, 3) : [];
    } catch { return []; }
  }
  return s.startsWith('data:image/') ? [s] : [];
}

export default function Page() {
  const [user, setUser] = useState(null);
  const [tab, setTab] = useState('home'); // 'home' | 'docs' | 'profile'
  const [dash, setDash] = useState(null);
  const [dashLoading, setDashLoading] = useState(false);
  const [chartPeriod, setChartPeriod] = useState<'day' | 'month' | 'year'>('day');
  const [chartActiveIdx, setChartActiveIdx] = useState(null);
  const [flowInfoOpen, setFlowInfoOpen] = useState(false);
  const [dailyData, setDailyData] = useState({ dates: [], selectedDate: '', items: [] });
  const [dailyDate, setDailyDate] = useState('');
  const [dailyLoading, setDailyLoading] = useState(false);
  const [dailyYear, setDailyYear] = useState('');
  const [dailyMonth, setDailyMonth] = useState('');
  const [dailyGroupBy, setDailyGroupBy] = useState('folder'); // 'folder' | 'status' | 'none'
  const [dailyStatusFilter, setDailyStatusFilter] = useState(() => {
    try {
      const u = JSON.parse(sessionStorage.getItem('user') || 'null');
      return u?.role === 'HEAD' ? 'wait_head' : u?.role === 'PCQI' ? 'wait_pcqi' : 'all';
    } catch { return 'all'; }
  }); // 'all' | 'wait_head' | 'wait_pcqi' | 'completed' | 'rejected'
  const [dailyQuery, setDailyQuery] = useState('');
  const [dailyCollapsedGroups, setDailyCollapsedGroups] = useState({});
  const [dailyCollapsedPeriods, setDailyCollapsedPeriods] = useState({});
  const [dailyFilterOpen, setDailyFilterOpen] = useState(() => (typeof window !== 'undefined' ? window.innerWidth >= 640 : false));
  const [dailySelectMode, setDailySelectMode] = useState(false);
  const [form, setForm] = useState({ username: '', password: '' });
  const [loginBusy, setLoginBusy] = useState(false);
  const [folderId, setFolderId] = useState('');
  const [breadcrumbs, setBreadcrumbs] = useState([]);
  const [pages, setPages] = useState([]);
  const [pageIdx, setPageIdx] = useState(0);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [selectMode, setSelectMode] = useState(false);
  const [selectedBatch, setSelectedBatch] = useState([]);
  const [selectingAll, setSelectingAll] = useState(false);
  const [focusFileId, setFocusFileId] = useState(null);
  const [pressedId, setPressedId] = useState(null);
  const [statusFilter, setStatusFilter] = useState(() => {
    try {
      const u = JSON.parse(sessionStorage.getItem('user') || 'null');
      return u?.role === 'HEAD' ? 'wait_head' : u?.role === 'PCQI' ? 'wait_pcqi' : 'all';
    } catch { return 'all'; }
  }); // 'all' | 'wait_head' | 'wait_pcqi' | 'completed' | 'rejected'
  const [query, setQuery] = useState('');
  const [filterYear, setFilterYear] = useState('');
  const [filterMonth, setFilterMonth] = useState('');
  const [sortBy, setSortBy] = useState('name_asc');
  const [filterOpen, setFilterOpen] = useState(() => (typeof window !== 'undefined' ? window.innerWidth >= 640 : false));
  const [msg, setMsg] = useState('');
  const [logoutConfirm, setLogoutConfirm] = useState(false);
  const [profileForm, setProfileForm] = useState({ displayName: '', firstName: '', lastName: '' });
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileMsg, setProfileMsg] = useState('');
  const [profilePadOpen, setProfilePadOpen] = useState(false);
  const [deleteProfileSigIdx, setDeleteProfileSigIdx] = useState(null);
  const [pinnedItems, setPinnedItems] = useState([]);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const cacheRef = useRef(new Map());
  const reqIdRef = useRef(0);
  const listRef = useRef(null);

  const scrollTop = () => {
    if (listRef.current) listRef.current.scrollTop = 0;
  };

  useEffect(() => {
    const u = sessionStorage.getItem('user');
    if (u) {
      const parsed = JSON.parse(u);
      setUser(parsed);
      try {
        const list = parseUserSigList(parsed?.sig_image);
        if (list.length) {
          localStorage.setItem(userKey('sigList', parsed.username), JSON.stringify(list));
          localStorage.setItem(userKey('sig', parsed.username), list[0]);
          sessionStorage.setItem(userKey('sig', parsed.username), list[0]);
        } else {
          localStorage.removeItem(userKey('sigList', parsed.username));
          localStorage.removeItem(userKey('sig', parsed.username));
          sessionStorage.removeItem(userKey('sig', parsed.username));
        }
      } catch {}
    }
    try {
      if (localStorage.getItem('sidebarCollapsed') === '1') setSidebarCollapsed(true);
    } catch {}
  }, []);

  const toggleSidebar = () => {
    setSidebarCollapsed(prev => {
      const next = !prev;
      try { localStorage.setItem('sidebarCollapsed', next ? '1' : '0'); } catch {}
      setTimeout(() => window.dispatchEvent(new Event('resize')), 220);
      return next;
    });
  };

  useEffect(() => {
    if (!user) return;
    setProfileForm({
      displayName: user.sig_opts?.displayName || user.name || '',
      firstName: user.first_name || '',
      lastName: user.last_name || ''
    });
  }, [user?.username, user?.name, user?.first_name, user?.last_name, user?.sig_opts?.displayName]);

  const defaultStatus = user?.role === 'HEAD' ? 'wait_head' : user?.role === 'PCQI' ? 'wait_pcqi' : 'all';
  useEffect(() => {
    if (!user?.role) return;
    const roleDefault = user.role === 'HEAD' ? 'wait_head' : user.role === 'PCQI' ? 'wait_pcqi' : 'all';
    setStatusFilter(roleDefault);
    setDailyStatusFilter(roleDefault);
  }, [user?.username, user?.role]);

  useEffect(() => {
    if (!user) return;
    const fromDb = user?.sig_opts?.pinnedItems;
    if (Array.isArray(fromDb)) {
      const onlyFolders = fromDb.filter(it => it && it.id && it.name && it.type !== 'file').slice(0, 30);
      setPinnedItems(onlyFolders);
      try { localStorage.setItem(userKey(PINS_KEY, user.username), JSON.stringify(onlyFolders)); } catch {}
    } else {
      setPinnedItems(loadLocalPins(user.username));
    }
  }, [user?.username]);

  const persistPins = nextPins => {
    const cleaned = nextPins.slice(0, 30);
    setPinnedItems(cleaned);
    try { localStorage.setItem(userKey(PINS_KEY, user?.username), JSON.stringify(cleaned)); } catch {}
    if (!user) return;
    fetch('/api/user/profile', {
      method: 'PATCH',
      headers: {
        'x-username': user.username,
        'x-passcode': user.password,
        'content-type': 'application/json'
      },
      body: JSON.stringify({ pinnedItems: cleaned })
    })
      .then(r => (r.ok ? r.json() : null))
      .then(d => {
        if (d?.ok && d.sig_opts) updateUser({ sig_opts: d.sig_opts });
      })
      .catch(() => {});
  };

  const togglePin = item => {
    const exists = pinnedItems.some(p => p.id === item.id);
    if (exists) {
      persistPins(pinnedItems.filter(p => p.id !== item.id));
      setMsg(`เลิกปักหมุดโฟลเดอร์ "${item.name}" แล้ว`);
      setTimeout(() => setMsg(''), 1800);
      return;
    }
    const pathText = breadcrumbs.map(b => b.name).join(' / ');
    const entry = {
      id: item.id,
      name: item.name,
      type: 'folder',
      parentId: item.parentId || folderId || '',
      path: pathText,
      status: item.status || statusFilter || 'all'
    };
    persistPins([entry, ...pinnedItems.filter(p => p.id !== item.id)].slice(0, 30));
    setMsg(`ปักหมุดโฟลเดอร์ "${item.name}" แล้ว`);
    setTimeout(() => setMsg(''), 1800);
  };

  const openPinned = p => {
    if (p.status === 'completed' || p.status === 'rejected') setStatusFilter(p.status);
    else if (statusFilter === 'completed' || statusFilter === 'rejected') setStatusFilter(defaultStatus);
    setQuery('');
    setFilterYear('');
    setFilterMonth('');
    setPageIdx(0);
    setSelectMode(false);
    setFolderId(p.id);
    setTab('docs');
  };

  const saveProfile = async e => {
    e.preventDefault();
    if (!user || profileSaving) return;
    setProfileSaving(true);
    setProfileMsg('');
    try {
      const r = await fetch('/api/user/profile', {
        method: 'PATCH',
        headers: {
          'x-username': user.username,
          'x-passcode': user.password,
          ...(user.session ? { 'x-session': user.session } : {}),
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          displayName: profileForm.displayName.trim(),
          firstName: profileForm.firstName.trim(),
          lastName: profileForm.lastName.trim()
        })
      });
      const d = await r.json();
      if (r.status === 401) { logout(); return setMsg('ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง'); }
      if (!r.ok) throw new Error(d.error || 'บันทึกไม่สำเร็จ');
      updateUser({
        name: d.name,
        first_name: d.first_name,
        last_name: d.last_name,
        sig_opts: d.sig_opts
      });
      setProfileMsg('บันทึกชื่อและข้อมูลผู้ใช้แล้ว');
      setTimeout(() => setProfileMsg(''), 2500);
    } catch (err) {
      setProfileMsg(err.message || 'บันทึกไม่สำเร็จ');
    } finally {
      setProfileSaving(false);
    }
  };

  const logout = () => {
    sessionStorage.clear();
    cacheRef.current.clear();
    setUser(null);
    setTab('home');
    setDash(null);
    setDailyData({ dates: [], selectedDate: '', items: [] });
    setDailyDate('');
    setStatusFilter('all');
    setDailyStatusFilter('all');
    setDailyQuery('');
    setDailySelectMode(false);
    setSelectedBatch([]);
    setFocusFileId(null);
    setPinnedItems([]);
    setProfileMsg('');
    setFolderId('');
    setBreadcrumbs([]);
    setPages([]);
    setPageIdx(0);
    setLogoutConfirm(false);
  };

  const updateUser = patch => {
    setUser(prev => {
      if (!prev) return prev;
      const next = { ...prev, ...patch };
      sessionStorage.setItem('user', JSON.stringify(next));
      return next;
    });
  };

  const persistProfileSigs = async nextList => {
    const cleaned = nextList.slice(0, 3);
    const serialized = cleaned.length ? JSON.stringify(cleaned) : '';
    try {
      if (cleaned.length) {
        localStorage.setItem(userKey('sigList', user?.username), serialized);
        localStorage.setItem(userKey('sig', user?.username), cleaned[0]);
        sessionStorage.setItem(userKey('sig', user?.username), cleaned[0]);
      } else {
        localStorage.removeItem(userKey('sigList', user?.username));
        localStorage.removeItem(userKey('sig', user?.username));
        sessionStorage.removeItem(userKey('sig', user?.username));
      }
    } catch {}
    updateUser({ sig_image: serialized });
    try {
      const r = await fetch('/api/user/profile', {
        method: 'PATCH',
        headers: {
          'x-username': user.username,
          'x-passcode': user.password,
          ...(user.session ? { 'x-session': user.session } : {}),
          'content-type': 'application/json'
        },
        body: JSON.stringify({ sigImage: serialized })
      });
      const d = await r.json().catch(() => ({}));
      if (r.status === 401) { logout(); return setMsg('ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง'); }
      if (!r.ok) {
        setProfileMsg(d.error || 'บันทึกลายเซ็นไม่สำเร็จ');
        return;
      }
      if (typeof d.sig_image === 'string') {
        updateUser({ sig_image: d.sig_image });
      }
      setProfileMsg(cleaned.length ? 'บันทึกลายเซ็นแล้ว' : 'ลบลายเซ็นแล้ว');
      setTimeout(() => setProfileMsg(''), 2000);
    } catch {
      setProfileMsg('บันทึกลายเซ็นไม่สำเร็จ');
    }
  };

  const handleAddProfileSig = dataUrl => {
    const current = parseUserSigList(user?.sig_image);
    if (current.length >= 3 && !current.includes(dataUrl)) {
      setProfilePadOpen(false);
      setProfileMsg('ลายเซ็นเต็มแล้ว (3/3) กรุณาลบของเดิมก่อน');
      setTimeout(() => setProfileMsg(''), 2500);
      return;
    }
    setProfilePadOpen(false);
    const nextList = [dataUrl, ...current.filter(x => x !== dataUrl)].slice(0, 3);
    persistProfileSigs(nextList);
  };

  const handleDeleteProfileSig = idx => {
    const current = parseUserSigList(user?.sig_image);
    const nextList = current.filter((_, i) => i !== idx);
    setDeleteProfileSigIdx(null);
    persistProfileSigs(nextList);
  };

  const handleSetPrimaryProfileSig = idx => {
    const current = parseUserSigList(user?.sig_image);
    if (idx <= 0 || !current[idx]) return;
    const nextList = [current[idx], ...current.filter((_, i) => i !== idx)];
    persistProfileSigs(nextList);
  };

  const load = async (targetId = folderId, silent = false, targetSort = sortBy, targetYear = filterYear, targetMonth = filterMonth, targetStatus = statusFilter) => {
    const reqId = ++reqIdRef.current;
    const mirrorSegs = breadcrumbs.slice(1).map(b => b.name).join('/');
    const cacheKey = `${targetId}|${mirrorSegs}|${targetSort}|${targetYear}|${targetMonth}|${targetStatus}`;
    const cached = cacheRef.current.get(cacheKey);
    if (cached) {
      setBreadcrumbs(cached.breadcrumbs);
      setPages(cached.pages);
      setMsg('');
    } else if (!silent) {
      setPages([]);
      setPageIdx(0);
      setLoading(true);
      setMsg('');
    }
    try {
      const qs = new URLSearchParams({ sort: targetSort, status: targetStatus });
      if (targetId && !String(targetId).startsWith('missing_')) qs.set('folderId', targetId);
      if (mirrorSegs) qs.set('mirrorPath', mirrorSegs);
      if (targetYear) qs.set('year', targetYear);
      if (targetMonth) qs.set('month', targetMonth);
      const r = await fetch(`/api/files?${qs.toString()}`, {
        headers: { 'x-username': user.username, 'x-passcode': user.password }
      });
      if (reqId !== reqIdRef.current) return;
      if (r.status === 401) { logout(); return setMsg('ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง'); }
      if (!r.ok) {
        if (cached) return;
        const err = await r.json().catch(() => ({}));
        return setMsg(err.error || 'โหลดรายการไม่ได้ กดรีเฟรชอีกครั้ง');
      }
      const data = await r.json();
      if (reqId !== reqIdRef.current) return;
      const firstPage = {
        folders: data.folders || [],
        files: data.files || [],
        nextPageToken: data.nextPageToken || null
      };
      const nextPages = cached?.pages?.length > 1 && silent
        ? [firstPage, ...cached.pages.slice(1)]
        : [firstPage];
      const entry = {
        breadcrumbs: data.breadcrumbs || [],
        pages: nextPages
      };
      cacheRef.current.set(cacheKey, entry);
      setBreadcrumbs(entry.breadcrumbs);
      setPages(entry.pages);
      if (!silent) setPageIdx(0);
      setMsg('');
    } finally {
      if (reqId === reqIdRef.current) setLoading(false);
    }
  };

  const goNextPage = async () => {
    const nextIdx = pageIdx + 1;
    if (nextIdx < pages.length) {
      setPageIdx(nextIdx);
      return;
    }
    const token = pages[pageIdx]?.nextPageToken;
    if (!token || loadingMore) return;
    setLoadingMore(true);
    const currentFolder = folderId;
    const currentSort = sortBy;
    const currentYear = filterYear;
    const currentMonth = filterMonth;
    const currentStatus = statusFilter;
    const cacheKey = `${currentFolder}|${currentSort}|${currentYear}|${currentMonth}|${currentStatus}`;
    const reqId = reqIdRef.current;
    try {
      const qs = new URLSearchParams({ pageToken: token, sort: currentSort, status: currentStatus });
      if (currentFolder) qs.set('folderId', currentFolder);
      if (currentYear) qs.set('year', currentYear);
      if (currentMonth) qs.set('month', currentMonth);
      const r = await fetch(`/api/files?${qs.toString()}`, {
        headers: { 'x-username': user.username, 'x-passcode': user.password }
      });
      if (r.status === 401) { logout(); return setMsg('ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง'); }
      if (!r.ok) {
        const err = await r.json().catch(() => ({}));
        return setMsg(err.error || 'โหลดหน้าถัดไปไม่สำเร็จ');
      }
      const data = await r.json();
      if (reqId !== reqIdRef.current) return;
      const newFolders = data.folders || [];
      const newFiles = data.files || [];
      const prev = cacheRef.current.get(cacheKey) || { breadcrumbs, pages };
      if (newFolders.length === 0 && newFiles.length === 0) {
        const updatedPages = prev.pages.map((p, idx) =>
          idx === pageIdx ? { ...p, nextPageToken: null } : p
        );
        cacheRef.current.set(cacheKey, { ...prev, pages: updatedPages });
        setPages(updatedPages);
        return;
      }
      const newPage = {
        folders: newFolders,
        files: newFiles,
        nextPageToken: data.nextPageToken || null
      };
      const merged = {
        breadcrumbs: data.breadcrumbs || prev.breadcrumbs,
        pages: [...prev.pages, newPage]
      };
      cacheRef.current.set(cacheKey, merged);
      setPages(merged.pages);
      setPageIdx(merged.pages.length - 1);
      setMsg('');
    } finally {
      setLoadingMore(false);
    }
  };

  const loadDashboard = async (silent = false) => {
    if (!user) return;
    if (!silent) setDashLoading(true);
    try {
      const r = await fetch('/api/dashboard', {
        headers: { 'x-username': user.username, 'x-passcode': user.password }
      });
      if (r.status === 401) { logout(); return setMsg('ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง'); }
      if (!r.ok) return;
      setDash(await r.json());
    } finally {
      if (!silent) setDashLoading(false);
    }
  };

  useEffect(() => {
    if (!user) return;
    import('./Signer'); // โหลดโค้ดหน้าเซ็น PDF ล่วงหน้า
    loadDashboard();
    load(folderId, false, sortBy, filterYear, filterMonth, statusFilter);
    const t = setInterval(() => {
      load(folderId, true, sortBy, filterYear, filterMonth, statusFilter);
      loadDashboard(true);
    }, 60000);
    return () => clearInterval(t);
  }, [user, folderId, sortBy, filterYear, filterMonth, statusFilter]);

  useEffect(() => {
    scrollTop();
  }, [folderId, pageIdx]);

  useEffect(() => {
    if (tab === 'batch') {
      requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
    }
  }, [tab]);

  const enter = async e => {
    e.preventDefault();
    setLoginBusy(true);
    setMsg('');
    try {
      const r = await fetch('/api/auth', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ username: form.username.trim(), password: form.password })
      });
      const d = await r.json();
      if (!r.ok) { setMsg(d.error || 'เข้าสู่ระบบไม่สำเร็จ'); return; }
      const u = { ...d, password: form.password, session: crypto.randomUUID() };
      sessionStorage.setItem('user', JSON.stringify(u));
      try {
        const list = parseUserSigList(u.sig_image);
        if (list.length) {
          localStorage.setItem(userKey('sigList', u.username), JSON.stringify(list));
          localStorage.setItem(userKey('sig', u.username), list[0]);
          sessionStorage.setItem(userKey('sig', u.username), list[0]);
        } else {
          localStorage.removeItem(userKey('sigList', u.username));
          localStorage.removeItem(userKey('sig', u.username));
          sessionStorage.removeItem(userKey('sig', u.username));
        }
      } catch {}
      setUser(u);
      setMsg('');
    } catch {
      setMsg('เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ ลองใหม่อีกครั้ง');
    } finally {
      setLoginBusy(false);
    }
  };

  const openFolder = id => {
    setQuery('');
    setFilterYear('');
    setFilterMonth('');
    setPageIdx(0);
    setSelectMode(false);
    setFolderId(id);
  };
  const toggleBatchFile = f => {
    setSelectedBatch(prev => {
      if (prev.some(x => x.id === f.id)) return prev.filter(x => x.id !== f.id);
      if (prev.length >= MAX_BATCH) {
        setMsg(`เลือกได้สูงสุด ${MAX_BATCH} ไฟล์ต่อรอบ`);
        setTimeout(() => setMsg(''), 2400);
        return prev;
      }
      return [...prev, f];
    });
  };
  const selectFirstN = (list, count) => {
    const picks = list.slice(0, count);
    setSelectedBatch(prev => {
      const existing = new Set(prev.map(x => x.id));
      const slots = Math.max(0, MAX_BATCH - prev.length);
      if (slots === 0) {
        setMsg(`เลือกครบสูงสุด ${MAX_BATCH} ไฟล์ต่อรอบแล้ว`);
        setTimeout(() => setMsg(''), 2400);
        return prev;
      }
      const added = picks.filter(f => !existing.has(f.id)).slice(0, slots);
      if (prev.length + added.length >= MAX_BATCH && picks.some(f => !existing.has(f.id) && !added.includes(f))) {
        setMsg(`เลือกให้แล้วสูงสุด ${MAX_BATCH} ไฟล์ต่อรอบ`);
        setTimeout(() => setMsg(''), 2400);
      }
      return [...prev, ...added];
    });
  };
  const selectAllAcrossPages = async () => {
    if (selectingAll || !user) return;
    setSelectingAll(true);
    const qLower = query.trim().toLowerCase();
    const matchFile = f => {
      if (statusFilter === 'wait_head' && (f.roles || []).includes('HEAD')) return false;
      if (statusFilter === 'wait_pcqi' && (f.roles || []).includes('PCQI')) return false;
      if (qLower && !String(f.name || '').toLowerCase().includes(qLower)) return false;
      return true;
    };

    const picked = [...selectedBatch];
    const existing = new Set(picked.map(x => x.id));
    let addedCount = 0;
    let errMsg = '';
    let token = null;

    try {
      // 1) เก็บจากทุกหน้าที่โหลดไว้แล้ว
      for (const pg of pages) {
        for (const f of pg.files || []) {
          if (picked.length >= MAX_BATCH) break;
          if (!matchFile(f) || existing.has(f.id)) continue;
          existing.add(f.id);
          picked.push(f);
          addedCount++;
        }
        if (picked.length >= MAX_BATCH) break;
      }
      if (addedCount > 0) setSelectedBatch([...picked]);

      // 2) ดึงหน้าถัดไปต่อ (ครั้งละ 100 รายการ) จนครบ MAX_BATCH หรือหมดหน้า
      token = pages[pages.length - 1]?.nextPageToken || null;
      let safety = 0;
      while (token && picked.length < MAX_BATCH && safety < 40) {
        safety++;
        setMsg(`กำลังดึงไฟล์ทุกหน้า… (${picked.length}/${MAX_BATCH})`);
        const qs = new URLSearchParams({
          pageToken: token,
          sort: sortBy,
          status: statusFilter,
          pageSize: '100'
        });
        if (folderId) qs.set('folderId', folderId);
        if (filterYear) qs.set('year', filterYear);
        if (filterMonth) qs.set('month', filterMonth);
        const r = await fetch(`/api/files?${qs.toString()}`, {
          headers: { 'x-username': user.username, 'x-passcode': user.password }
        });
        if (r.status === 401) { logout(); return setMsg('ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง'); }
        if (!r.ok) {
          const d = await r.json().catch(() => ({}));
          errMsg = d.error || 'ดึงหน้าถัดไปไม่สำเร็จ';
          break;
        }
        const data = await r.json();
        const batchFiles = data.files || [];
        const nextToken = data.nextPageToken || null;
        if (!batchFiles.length && !(data.folders || []).length) break;
        if (nextToken && nextToken === token) break;

        let addedThisPage = 0;
        for (const f of batchFiles) {
          if (picked.length >= MAX_BATCH) break;
          if (!matchFile(f) || existing.has(f.id)) continue;
          existing.add(f.id);
          picked.push(f);
          addedCount++;
          addedThisPage++;
        }
        if (addedThisPage > 0) setSelectedBatch([...picked]);
        token = nextToken;
      }

      if (errMsg) {
        setMsg(`${errMsg} (เลือกได้แล้ว ${picked.length} ไฟล์)`);
      } else if (picked.length >= MAX_BATCH && token) {
        setMsg(`เลือกครบสูงสุด ${MAX_BATCH} ไฟล์ต่อรอบแล้ว`);
      } else {
        setMsg(`เลือกเพิ่ม ${addedCount} ไฟล์ (รวม ${picked.length}/${MAX_BATCH})`);
      }
      setTimeout(() => setMsg(''), 3200);
    } catch (err) {
      setMsg(`ดึงไฟล์ไม่สำเร็จ: ${err?.message || 'เครือข่ายขัดข้อง'} (ได้แล้ว ${picked.length} ไฟล์)`);
      setTimeout(() => setMsg(''), 3500);
    } finally {
      setSelectingAll(false);
    }
  };
  const importLocalPdfs = (fileListLike: FileList | File[] | null | undefined) => {
    const incoming = Array.from(fileListLike || []).filter(
      (f: File) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name || '')
    );
    if (!incoming.length) {
      setMsg('กรุณาเลือกไฟล์ PDF เท่านั้น');
      setTimeout(() => setMsg(''), 2200);
      return;
    }
    setSelectedBatch(prev => {
      const next = [...prev];
      let added = 0;
      let hitLimit = false;
      for (const f of incoming) {
        const dup = next.some(x => x.isLocal && x.name === f.name && x.size === f.size);
        if (dup) continue;
        if (next.length >= MAX_BATCH) {
          hitLimit = true;
          break;
        }
        next.push({
          id: `local_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          name: f.name,
          size: f.size,
          roles: [],
          isLocal: true,
          localFile: f
        });
        added++;
      }
      if (hitLimit) {
        setMsg(`นำเข้าได้สูงสุด ${MAX_BATCH} ไฟล์ต่อรอบ (เพิ่มได้ ${added} ไฟล์)`);
        setTimeout(() => setMsg(''), 2800);
      } else if (added > 0) {
        setMsg(`นำเข้าไฟล์ PDF แล้ว ${added} ไฟล์`);
        setTimeout(() => setMsg(''), 2000);
      }
      return next;
    });
  };
  const removeBatchItem = id => {
    setSelectedBatch(prev => prev.filter(x => x.id !== id));
  };
  const handleFolderClick = id => {
    setPressedId(id);
    setTimeout(() => {
      setPressedId(null);
      openFolder(id);
    }, 140);
  };
  const changeStatus = nextStatus => {
    setPageIdx(0);
    if (nextStatus === 'completed' || nextStatus === 'rejected') {
      setSelectMode(false);
    }
    setStatusFilter(nextStatus);
  };
  const isReadOnlyStatus = statusFilter === 'completed' || statusFilter === 'rejected';
  const handleFileClick = f => {
    if (f.status === 'completed' || statusFilter === 'completed') {
      setMsg('เอกสารนี้อนุมัติครบทั้ง 2 บทบาทแล้ว');
      setTimeout(() => setMsg(''), 2400);
      return;
    }
    if (f.status === 'rejected' || statusFilter === 'rejected') {
      const by = f.rejection?.name ? ` โดย ${f.rejection.name}` : '';
      const rsn = f.rejection?.reason ? ` (${f.rejection.reason})` : '';
      setMsg(`เอกสารนี้ถูกไม่อนุมัติ${by}${rsn}`);
      setTimeout(() => setMsg(''), 3200);
      return;
    }
    setPressedId(f.id);
    setTimeout(() => {
      setPressedId(null);
      setSelectedBatch(prev => (prev.some(x => x.id === f.id) ? prev : [...prev, f]));
      setFocusFileId(f.id);
      setTab('batch');
    }, 140);
  };

  if (!user) return (
    <main className="min-h-screen grid place-items-center p-4">
      <form onSubmit={enter} className="w-full max-w-sm rounded-2xl bg-white/90 backdrop-blur border border-slate-200/80 shadow-xl shadow-slate-900/5 p-6 space-y-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-blue-900 text-white grid place-items-center shadow-md shadow-blue-950/20">
            <svg className="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path strokeLinecap="round" strokeLinejoin="round" d="M16.862 4.487a2.1 2.1 0 1 1 2.97 2.97L7.5 19.79 3 21l1.21-4.5L16.862 4.487Z" />
            </svg>
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900 leading-tight">EasySign Drive</h1>
            <p className="text-xs text-slate-500">ระบบเซ็นเอกสาร PDF ออนไลน์</p>
          </div>
        </div>

        <div className="space-y-3 pt-1">
          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-600">ชื่อผู้ใช้</span>
            <input className={fieldCls} required autoComplete="username" placeholder="เช่น user" value={form.username} onChange={e => setForm({ ...form, username: e.target.value })} />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-600">รหัสผ่าน</span>
            <input className={fieldCls} required autoComplete="current-password" type="password" placeholder="••••••••" value={form.password} onChange={e => setForm({ ...form, password: e.target.value })} />
          </label>
        </div>

        {msg && (
          <p role="status" className="text-xs font-medium text-rose-700 bg-rose-50 border border-rose-100 rounded-xl px-3 py-2">
            {msg}
          </p>
        )}

        <button className={primaryBtn + ' w-full h-11'} disabled={loginBusy}>
          {loginBusy ? 'กำลังตรวจสอบ…' : 'เข้าสู่ระบบ'}
        </button>
      </form>
    </main>
  );

  const currentPage = pages[pageIdx] || { folders: [], files: [], nextPageToken: null };
  const folders = currentPage.folders;
  const files = currentPage.files;
  const totalOnPage = folders.length + files.length;
  const hasNext = totalOnPage > 0 && (pageIdx + 1 < pages.length || !!currentPage.nextPageToken);
  const yearSet = new Set(['2027', '2026', '2025', '2024']);
  for (const item of files) {
    const { year } = getItemYearMonth(item);
    if (year) yearSet.add(year);
  }
  const availableYears = [...yearSet].sort((a, b) => b.localeCompare(a));

  const q = query.trim().toLowerCase();
  const visibleFolders = folders.filter(f => !q || f.name.toLowerCase().includes(q));
  const visibleFiles = files
    .filter(f => {
      if (statusFilter === 'wait_head') return !f.roles.includes('HEAD');
      if (statusFilter === 'wait_pcqi') return !f.roles.includes('PCQI');
      return true;
    })
    .filter(f => !q || f.name.toLowerCase().includes(q));

  let rangeOffset = 0;
  const pageRanges = pages.map(pg => {
    const count = pg.folders.length + pg.files.length;
    const start = rangeOffset + 1;
    const end = rangeOffset + count;
    rangeOffset = end;
    return count > 0 ? `${start}–${end}` : `${start}`;
  });

  const savedSigs = parseUserSigList(user.sig_image);
  const myPendingCount = user.role === 'HEAD' ? (dash?.waitingHead || 0) : (dash?.waitingPcqi || 0);
  const statusCounts = dash ? {
    wait_head: dash.waitingHead ?? 0,
    wait_pcqi: dash.waitingPcqi ?? 0,
    completed: dash.completed ?? 0,
    rejected: dash.rejectedCount ?? 0
  } : null;
  const loadDaily = async (targetDate = dailyDate, forceRefresh = false) => {
    if (!user) return;
    setDailyLoading(true);
    try {
      const params = new URLSearchParams();
      if (targetDate) params.set('date', targetDate);
      if (forceRefresh) params.set('refresh', '1');
      const qs = params.toString() ? `?${params.toString()}` : '';
      const r = await fetch(`/api/daily${qs}`, {
        headers: { 'x-username': user.username, 'x-passcode': user.password }
      });
      if (r.status === 401) { logout(); return setMsg('ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง'); }
      if (!r.ok) return;
      const d = await r.json();
      setDailyData({
        dates: d.dates || [],
        selectedDate: d.selectedDate || targetDate || todayBangkok(),
        items: d.items || []
      });
      if (!targetDate && d.selectedDate) setDailyDate(d.selectedDate);
    } finally {
      setDailyLoading(false);
    }
  };

  const activeDailyDate = dailyDate || dailyData.selectedDate || '';
  const allDailyDates = dailyData.dates || [];
  const dailyYears = [...new Set(allDailyDates.map(d => d.date.slice(0, 4)).filter(Boolean))]
    .sort((a, b) => b.localeCompare(a));
  const monthsInSelectedYear = [...new Set(
    allDailyDates
      .filter(d => !dailyYear || d.date.startsWith(`${dailyYear}-`))
      .map(d => d.date.slice(5, 7))
      .filter(Boolean)
  )].sort((a, b) => a.localeCompare(b));
  const filteredDailyDates = allDailyDates
    .filter(d => (!dailyYear || d.date.slice(0, 4) === dailyYear) && (!dailyMonth || d.date.slice(5, 7) === dailyMonth))
    .sort((a, b) => b.date.localeCompare(a.date));
  const dayItems = dailyData.items || [];
  const dayStats = {
    all: dayItems.length,
    wait_head: dayItems.filter(f => f.status !== 'completed' && f.status !== 'rejected' && !(f.roles || []).includes('HEAD')).length,
    wait_pcqi: dayItems.filter(f => f.status !== 'completed' && f.status !== 'rejected' && !(f.roles || []).includes('PCQI')).length,
    completed: dayItems.filter(f => f.status === 'completed').length,
    rejected: dayItems.filter(f => f.status === 'rejected').length
  };
  const dq = dailyQuery.trim().toLowerCase();
  const visibleDayItems = dayItems.filter(f => {
    if (dailyStatusFilter === 'completed' && f.status !== 'completed') return false;
    if (dailyStatusFilter === 'rejected' && f.status !== 'rejected') return false;
    if (dailyStatusFilter === 'wait_head' && (f.status === 'completed' || f.status === 'rejected' || (f.roles || []).includes('HEAD'))) return false;
    if (dailyStatusFilter === 'wait_pcqi' && (f.status === 'completed' || f.status === 'rejected' || (f.roles || []).includes('PCQI'))) return false;
    if (dq && !String(f.name || '').toLowerCase().includes(dq) && !String(f.folderPath || '').toLowerCase().includes(dq)) return false;
    return true;
  });
  const isSignableDaily = f => f.status !== 'completed' && f.status !== 'rejected';
  const signableVisibleItems = visibleDayItems.filter(isSignableDaily);
  const selectDailyDate = val => {
    setDailyDate(val);
    if (val) {
      const y = val.slice(0, 4);
      const m = val.slice(5, 7);
      if (dailyYear && dailyYear !== y) setDailyYear('');
      if (dailyMonth && dailyMonth !== m) setDailyMonth('');
    }
    loadDaily(val);
  };
  const activeDailyDateIdx = filteredDailyDates.findIndex(d => d.date === activeDailyDate);
  const goOlderDay = () => {
    if (activeDailyDateIdx >= 0 && activeDailyDateIdx + 1 < filteredDailyDates.length) {
      selectDailyDate(filteredDailyDates[activeDailyDateIdx + 1].date);
    }
  };
  const goNewerDay = () => {
    if (activeDailyDateIdx > 0) {
      selectDailyDate(filteredDailyDates[activeDailyDateIdx - 1].date);
    }
  };
  const handleDailyYearChange = nextYear => {
    setDailyYear(nextYear);
    const validMonths = new Set(
      allDailyDates.filter(d => !nextYear || d.date.startsWith(`${nextYear}-`)).map(d => d.date.slice(5, 7))
    );
    const nextMonth = dailyMonth && validMonths.has(dailyMonth) ? dailyMonth : '';
    if (nextMonth !== dailyMonth) setDailyMonth(nextMonth);
    const matching = allDailyDates.filter(d =>
      (!nextYear || d.date.slice(0, 4) === nextYear) &&
      (!nextMonth || d.date.slice(5, 7) === nextMonth)
    );
    if (matching.length && !matching.some(d => d.date === activeDailyDate)) {
      setDailyDate(matching[0].date);
      loadDaily(matching[0].date);
    }
  };
  const handleDailyMonthChange = nextMonth => {
    setDailyMonth(nextMonth);
    const matching = allDailyDates.filter(d =>
      (!dailyYear || d.date.slice(0, 4) === dailyYear) &&
      (!nextMonth || d.date.slice(5, 7) === nextMonth)
    );
    if (matching.length && !matching.some(d => d.date === activeDailyDate)) {
      setDailyDate(matching[0].date);
      loadDaily(matching[0].date);
    }
  };

  const docsActiveCount =
    (query.trim() ? 1 : 0) +
    (filterYear ? 1 : 0) +
    (filterMonth ? 1 : 0) +
    (sortBy !== 'name_asc' ? 1 : 0) +
    (statusFilter !== defaultStatus ? 1 : 0);

  const dailyActiveCount =
    (dailyStatusFilter !== defaultStatus ? 1 : 0) +
    (dailyQuery.trim() ? 1 : 0) +
    (dailyYear ? 1 : 0) +
    (dailyMonth ? 1 : 0);

  const navItems = [
    { id: 'home', label: 'หน้าแรก', icon: <HomeIcon /> },
    { id: 'batch', label: 'เซ็นเอกสาร', icon: <BatchIcon />, badge: selectedBatch.length || 0, badgeTone: 'teal' },
    { id: 'docs', label: 'เอกสาร', icon: <DocsIcon />, badge: myPendingCount || 0, badgeTone: 'amber' },
    { id: 'daily', label: 'รายวัน', icon: <CalendarIcon /> },
    { id: 'profile', label: 'โปรไฟล์', icon: <UserIcon /> }
  ];

  return (
    <div className="h-dvh flex flex-col sm:flex-row overflow-hidden">
      {/* เมนูข้างซ้ายสำหรับคอม (ย่อ/ขยายด้านล่าง) */}
      <aside className={`hidden sm:flex sm:flex-col shrink-0 bg-white border-r border-slate-200/80 justify-between px-3 pt-2 pb-3 overflow-hidden transition-[width] duration-200 ease-out ${
        sidebarCollapsed ? 'w-16' : 'w-56'
      }`}>
        <div className="space-y-4">
          <div className="h-10 flex items-center">
            <div className="w-10 h-10 grid place-items-center shrink-0">
              <div className="w-9 h-9 rounded-xl bg-blue-900 text-white grid place-items-center shadow-sm">
                <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M16.862 4.487a2.1 2.1 0 1 1 2.97 2.97L7.5 19.79 3 21l1.21-4.5L16.862 4.487Z" />
                </svg>
              </div>
            </div>
            <div className={`ml-2 min-w-0 whitespace-nowrap overflow-hidden transition-opacity duration-150 ${
              sidebarCollapsed ? 'opacity-0 pointer-events-none' : 'opacity-100'
            }`}>
              <h1 className="text-sm font-bold text-slate-900 leading-tight truncate">EasySign Drive</h1>
              <p className="text-[11px] text-slate-500 truncate">ระบบเซ็นเอกสาร PDF</p>
            </div>
          </div>

          <nav aria-label="เมนูหลัก" className="space-y-1">
            {navItems.map(item => (
              <button
                key={item.id}
                type="button"
                title={item.label}
                onClick={() => {
                  setTab(item.id);
                  if (item.id === 'home') loadDashboard(true);
                  if (item.id === 'daily') loadDaily(dailyDate);
                }}
                className={`relative w-full h-10 flex items-center rounded-xl text-sm font-medium transition-colors ${
                  tab === item.id
                    ? 'bg-blue-900 text-white shadow-sm'
                    : 'text-slate-600 hover:bg-blue-50/70 hover:text-blue-950'
                }`}
              >
                <span className="relative w-10 h-10 grid place-items-center shrink-0">
                  {item.icon}
                  {sidebarCollapsed && item.badge > 0 && (
                    <span className={`absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full text-white text-[9px] font-bold grid place-items-center tabular-nums shadow-sm ${
                      item.badgeTone === 'amber' ? 'bg-amber-600' : 'bg-emerald-600'
                    }`}>
                      {item.badgeTone === 'amber' ? fmtNum(item.badge) : item.badge}
                    </span>
                  )}
                </span>
                <div className={`flex-1 min-w-0 flex items-center gap-2 pr-2.5 overflow-hidden whitespace-nowrap transition-opacity duration-150 ${
                  sidebarCollapsed ? 'opacity-0 pointer-events-none' : 'opacity-100'
                }`}>
                  <span className="flex-1 text-left truncate">{item.label}</span>
                  {item.badge > 0 && (
                    <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold tabular-nums shrink-0 ${
                      tab === item.id
                        ? 'bg-white/25 text-white'
                        : item.badgeTone === 'amber'
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-emerald-100 text-emerald-800'
                    }`}>
                      {item.badgeTone === 'amber' ? fmtNum(item.badge) : item.badge}
                    </span>
                  )}
                </div>
              </button>
            ))}
          </nav>
        </div>

        <div className="border-t border-slate-100 pt-2.5 space-y-1.5">
          <button
            type="button"
            title={`${user.name} (${ROLES[user.role]}) — เปิดโปรไฟล์`}
            onClick={() => setTab('profile')}
            className={`w-full h-11 flex items-center rounded-xl text-left transition-colors hover:bg-slate-100 ${
              tab === 'profile' ? 'bg-blue-50 ring-1 ring-inset ring-blue-100' : ''
            }`}
          >
            <span className="w-10 h-11 grid place-items-center shrink-0">
              <div className="w-8 h-8 rounded-lg bg-blue-900 text-white text-xs font-bold grid place-items-center">
                {(user.name || user.username || 'U').slice(0, 1).toUpperCase()}
              </div>
            </span>
            <div className={`ml-1.5 pr-2 min-w-0 flex-1 whitespace-nowrap overflow-hidden transition-opacity duration-150 ${
              sidebarCollapsed ? 'opacity-0 pointer-events-none' : 'opacity-100'
            }`}>
              <p className="text-xs font-semibold text-slate-900 truncate">{user.name}</p>
              <p className="text-[10px] text-blue-900 font-medium truncate">
                {ROLES[user.role]} · @{user.username}
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={toggleSidebar}
            title={sidebarCollapsed ? 'ขยายเมนู' : 'ย่อเมนู'}
            aria-label={sidebarCollapsed ? 'ขยายเมนู' : 'ย่อเมนู'}
            className="w-full h-8 flex items-center rounded-xl ring-1 ring-inset ring-slate-200 bg-slate-50/80 hover:bg-slate-100 text-slate-500 hover:text-slate-800 font-medium text-xs transition-colors"
          >
            <span className="w-10 h-8 grid place-items-center shrink-0">
              <svg className={`w-3.5 h-3.5 transition-transform duration-200 ${sidebarCollapsed ? 'rotate-180' : ''}`} viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                <path fillRule="evenodd" d="M12.78 15.78a.75.75 0 0 1-1.06 0l-5.25-5.25a.75.75 0 0 1 0-1.06l5.25-5.25a.75.75 0 1 1 1.06 1.06L8.06 10l4.72 4.72a.75.75 0 0 1 0 1.06Z" clipRule="evenodd" />
              </svg>
            </span>
            <span className={`pr-3 whitespace-nowrap overflow-hidden transition-opacity duration-150 ${
              sidebarCollapsed ? 'opacity-0 pointer-events-none' : 'opacity-100'
            }`}>
              ย่อเมนู
            </span>
          </button>
        </div>
      </aside>

      <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
      {tab !== 'batch' && (
      <header className="shrink-0 z-20 bg-white/92 backdrop-blur-md border-b border-slate-200/80">
        {/* แถบบนหลัก: ความสูง ระยะขอบ และแนวจัดวางเท่ากันทุกหน้า (รวมหน้าเซ็น) */}
        <div className="w-full max-w-6xl mx-auto px-3 sm:px-5 h-11 sm:h-12 flex items-center justify-between gap-2 sm:gap-3">
          <div className="flex items-center gap-2 min-w-0 shrink-0">
            <div className="sm:hidden w-8 h-8 rounded-xl bg-blue-900 text-white grid place-items-center shrink-0 shadow-sm">
              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                <path strokeLinecap="round" strokeLinejoin="round" d="M16.862 4.487a2.1 2.1 0 1 1 2.97 2.97L7.5 19.79 3 21l1.21-4.5L16.862 4.487Z" />
              </svg>
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-[15px] font-bold text-slate-900 leading-tight truncate whitespace-nowrap">
                {tab === 'home' ? 'หน้าแรก' : tab === 'docs' ? 'เอกสาร' : tab === 'daily' ? 'รายวัน' : 'โปรไฟล์'}
              </h2>
              <p className="sm:hidden text-[10px] text-slate-500 truncate leading-tight">
                {user.name} · <span className="text-blue-900 font-medium">{ROLES[user.role]}</span>
              </p>
            </div>
          </div>

          {/* ตัวกรองกลางแถบบนตามแต่ละเมนู */}
          {tab === 'home' && (
            <div className="flex-1 min-w-0 flex items-center justify-end gap-2">
              <span className="hidden sm:inline-flex items-center gap-1.5 rounded-lg bg-slate-50 border border-slate-200/80 px-2.5 h-8 text-[11px] font-medium text-slate-600 whitespace-nowrap tabular-nums">
                <CalendarIcon />
                <span>วันนี้ {formatThaiDate(todayBangkok())}</span>
              </span>
            </div>
          )}

          {tab === 'profile' && <div className="flex-1" />}

          {(tab === 'docs' || tab === 'daily') && (() => {
            const isDocs = tab === 'docs';
            const isFilterOpen = isDocs ? filterOpen : dailyFilterOpen;
            const toggleFilter = () => (isDocs ? setFilterOpen(v => !v) : setDailyFilterOpen(v => !v));
            const activeFilterCount = isDocs ? docsActiveCount : dailyActiveCount;
            const isSelectActive = isDocs ? selectMode : dailySelectMode;
            const selectDisabled = !isSelectActive && (isDocs ? (isReadOnlyStatus || visibleFiles.length === 0) : signableVisibleItems.length === 0);
            const toggleSelect = () => (isDocs ? setSelectMode(prev => !prev) : setDailySelectMode(prev => !prev));
            return (
              <div className="flex-1 min-w-0 flex items-center justify-end gap-1.5 sm:gap-2">
                <button
                  type="button"
                  aria-expanded={isFilterOpen}
                  aria-label="ตัวกรอง"
                  title={activeFilterCount > 0 ? `ตัวกรอง (${activeFilterCount})` : 'ตัวกรอง'}
                  onClick={toggleFilter}
                  className={`relative shrink-0 w-8 h-8 inline-flex items-center justify-center rounded-lg border transition-colors ${
                    isFilterOpen
                      ? 'bg-slate-800 border-slate-800 text-white shadow-sm'
                      : activeFilterCount > 0
                        ? 'bg-sky-50 border-sky-300 text-sky-900 hover:bg-sky-100/70'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M3 5h18l-7 8v6l-4-2v-4L3 5Z" />
                  </svg>
                  {activeFilterCount > 0 && (
                    <span className="absolute -top-1.5 -right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-sky-600 text-white text-[9px] font-bold tabular-nums inline-flex items-center justify-center shadow-sm ring-2 ring-white">
                      {activeFilterCount}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  disabled={selectDisabled}
                  onClick={toggleSelect}
                  className={`relative overflow-hidden shrink-0 w-[82px] sm:w-[108px] h-8 inline-flex items-center justify-center gap-1.5 rounded-lg border text-[11px] sm:text-xs font-semibold whitespace-nowrap transition-all duration-200 hover:-translate-y-px active:translate-y-0 active:scale-[0.96] disabled:opacity-35 disabled:shadow-none disabled:hover:translate-y-0 ${
                    isSelectActive
                      ? 'bg-emerald-600 hover:bg-emerald-700 border-emerald-600 text-white shadow-sm shadow-emerald-950/20 ring-2 ring-emerald-500/25'
                      : 'btn-select-shine bg-blue-900 hover:bg-blue-800 border-blue-900 text-white shadow-sm shadow-blue-950/25'
                  }`}
                >
                  <span key={isSelectActive ? 'icon-done' : 'icon-pick'} className="select-icon-pop inline-flex items-center justify-center shrink-0">
                    {isSelectActive ? (
                      <svg className="w-3.5 h-3.5" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                        <path fillRule="evenodd" d="M16.704 4.153a.75.75 0 0 1 .143 1.052l-8 10.5a.75.75 0 0 1-1.127.075l-4.5-4.5a.75.75 0 0 1 1.06-1.06l3.894 3.893 7.48-9.817a.75.75 0 0 1 1.05-.143Z" clipRule="evenodd" />
                      </svg>
                    ) : (
                      <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" aria-hidden="true">
                        <rect x="4" y="4" width="16" height="16" rx="3" />
                        <path strokeLinecap="round" strokeLinejoin="round" d="m8.5 12.2 2.3 2.3 4.7-4.8" />
                      </svg>
                    )}
                  </span>
                  <span key={isSelectActive ? 'lbl-done' : 'lbl-pick'} className="select-label-in inline-flex items-center">
                    <span className="sm:hidden">{isSelectActive ? 'เสร็จสิ้น' : 'เลือก'}</span>
                    <span className="hidden sm:inline">{isSelectActive ? 'เสร็จสิ้น' : 'เลือกเซ็น'}</span>
                  </span>
                </button>
              </div>
            );
          })()}

          {tab !== 'profile' && (
            <button
              className="shrink-0 inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-medium w-8 sm:w-auto sm:px-2.5 h-8 text-xs disabled:opacity-50"
              onClick={() => (tab === 'docs' ? load(folderId) : tab === 'daily' ? loadDaily(dailyDate, true) : loadDashboard())}
              disabled={tab === 'docs' ? loading : tab === 'daily' ? dailyLoading : dashLoading}
              title="รีเฟรช"
              aria-label="รีเฟรช"
            >
              <RefreshIcon spin={tab === 'docs' ? loading : tab === 'daily' ? dailyLoading : dashLoading} />
              <span className="hidden sm:inline">รีเฟรช</span>
            </button>
          )}
        </div>

      </header>
      )}

      {tab === 'home' && (
        <main className="flex-1 min-h-0 w-full px-3 sm:px-5 py-2.5 sm:py-3 overflow-y-auto thin-scroll">
          <div className="w-full max-w-6xl mx-auto space-y-2.5 sm:space-y-3">
            {selectedBatch.length > 0 && (
              <section className="rounded-2xl bg-blue-950 text-white px-3.5 py-2 sm:px-4 shadow-sm flex items-center justify-between gap-3">
                <p className="text-xs font-medium text-blue-50 truncate tabular-nums">
                  มีเอกสารที่เลือกไว้ <span className="font-bold text-amber-300">{fmtNum(selectedBatch.length)}</span> ไฟล์
                </p>
                <button
                  type="button"
                  onClick={() => setTab('batch')}
                  className="shrink-0 inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 active:scale-[0.98] text-white font-semibold px-3.5 h-8 text-xs shadow-sm whitespace-nowrap transition-colors"
                >
                  <BatchIcon />
                  <span>เซ็นต่อ</span>
                </button>
              </section>
            )}

            {/* การ์ดสรุปสถานะ 4 ช่อง */}
            <section className="space-y-1.5">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-2.5">
                {[
                  {
                    status: 'wait_head',
                    label: 'รอหัวหน้า',
                    sub: user.role === 'HEAD' ? 'งานของคุณ' : 'รอดำเนินการ',
                    count: dash?.waitingHead,
                    ring: user.role === 'HEAD'
                      ? 'border-amber-300 bg-amber-50/40 hover:bg-amber-50/80 ring-1 ring-inset ring-amber-200'
                      : 'border-amber-200/80 hover:border-amber-300 bg-white hover:bg-amber-50/30',
                    dot: 'bg-amber-500',
                    text: 'text-amber-700',
                    num: 'text-amber-900',
                    mine: user.role === 'HEAD'
                  },
                  {
                    status: 'wait_pcqi',
                    label: 'รอ PCQI',
                    sub: user.role === 'PCQI' ? 'งานของคุณ' : 'รอดำเนินการ',
                    count: dash?.waitingPcqi,
                    ring: user.role === 'PCQI'
                      ? 'border-sky-300 bg-sky-50/40 hover:bg-sky-50/80 ring-1 ring-inset ring-sky-200'
                      : 'border-sky-200/80 hover:border-sky-300 bg-white hover:bg-sky-50/30',
                    dot: 'bg-sky-500',
                    text: 'text-sky-700',
                    num: 'text-sky-900',
                    mine: user.role === 'PCQI'
                  },
                  {
                    status: 'completed',
                    label: 'อนุมัติครบ',
                    sub: 'เซ็นครบทั้ง 2 ฝ่าย',
                    count: dash?.completed,
                    ring: 'border-emerald-200/80 hover:border-emerald-300 bg-white hover:bg-emerald-50/30',
                    dot: 'bg-emerald-500',
                    text: 'text-emerald-700',
                    num: 'text-emerald-900',
                    mine: false
                  },
                  {
                    status: 'rejected',
                    label: 'ไม่อนุมัติ',
                    sub: 'ส่งกลับแก้ไข',
                    count: dash?.rejectedCount,
                    ring: 'border-rose-200/80 hover:border-rose-300 bg-white hover:bg-rose-50/30',
                    dot: 'bg-rose-500',
                    text: 'text-rose-700',
                    num: 'text-rose-900',
                    mine: false
                  }
                ].map(card => (
                  <button
                    key={card.status}
                    type="button"
                    onClick={() => { changeStatus(card.status); setTab('docs'); }}
                    className={`text-left rounded-2xl border shadow-sm px-3 py-2.5 sm:px-3.5 transition-all active:scale-[0.99] flex items-center justify-between gap-2 ${card.ring}`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className={`w-2 h-2 rounded-full shrink-0 ${card.dot}`} />
                        <span className={`text-[11px] sm:text-xs font-bold truncate ${card.text}`}>
                          {card.label}
                        </span>
                      </div>
                      <p className={`text-[10px] truncate mt-0.5 ${card.mine ? 'text-blue-900 font-semibold' : 'text-slate-400'}`}>
                        {card.sub}
                      </p>
                    </div>
                    <span className={`text-xl sm:text-2xl font-bold tabular-nums leading-none shrink-0 ${card.num}`}>
                      {dashLoading && !dash ? '…' : fmtNum(card.count ?? 0)}
                    </span>
                  </button>
                ))}
              </div>
            </section>

            {/* โฟลเดอร์ที่ปักหมุด (ทางลัดเข้าโฟลเดอร์ประจำ) */}
            {pinnedItems.length > 0 && (
              <section className="rounded-2xl bg-white border border-amber-200/80 shadow-sm px-3 sm:px-3.5 py-2 flex items-center gap-2 min-w-0">
                <span className="shrink-0 inline-flex items-center gap-1 text-[11px] font-bold text-amber-800 whitespace-nowrap">
                  <PinIcon filled />
                  <span>ปักหมุด ({pinnedItems.length})</span>
                </span>
                <div className="flex-1 min-w-0 flex items-center gap-1.5 overflow-x-auto thin-scroll">
                  {pinnedItems.map(p => (
                    <div
                      key={p.id}
                      className="shrink-0 inline-flex items-center rounded-lg border border-amber-200 bg-amber-50/75 hover:bg-amber-100/80 text-amber-950 overflow-hidden h-7 max-w-[190px] transition-colors"
                    >
                      <button
                        type="button"
                        onClick={() => openPinned(p)}
                        title={p.path ? `${p.path} / ${p.name}` : p.name}
                        className="px-2 h-full inline-flex items-center gap-1 text-[11px] font-medium min-w-0"
                      >
                        <span className="truncate">{p.name}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => togglePin(p)}
                        title="เลิกปักหมุดโฟลเดอร์"
                        aria-label={`เลิกปักหมุด ${p.name}`}
                        className="px-1.5 h-full border-l border-amber-200/80 text-amber-600 hover:bg-rose-50 hover:text-rose-600 text-xs leading-none"
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* แผนภูมิแท่งความเคลื่อนไหว (วัน/เดือน/ปี) + การเซ็นล่าสุด */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 sm:gap-3 items-stretch">
              {/* แผนภูมิแท่งเทียบยอดเซ็น หัวหน้า vs PCQI (สลับดู 7 วัน / เดือน / ปี) */}
              {(() => {
                const todayStr = todayBangkok();
                const curYm = todayStr.slice(0, 7);
                const curYear = todayStr.slice(0, 4);
                const curYearNum = Number(curYear) || new Date().getFullYear();
                const curMonthNum = Number(todayStr.slice(5, 7)) || (new Date().getMonth() + 1);

                const fallbackDay = Array.from({ length: 7 }, (_, i) => {
                  const d = new Date(Date.now() - (6 - i) * 86_400_000);
                  const parts = new Intl.DateTimeFormat('en-CA', {
                    timeZone: 'Asia/Bangkok', year: 'numeric', month: '2-digit', day: '2-digit'
                  }).formatToParts(d);
                  const y = parts.find(p => p.type === 'year')?.value;
                  const m = parts.find(p => p.type === 'month')?.value;
                  const day = parts.find(p => p.type === 'day')?.value;
                  return { date: y && m && day ? `${y}-${m}-${day}` : '', head: 0, pcqi: 0, total: 0 };
                });
                const fallbackMonth = Array.from({ length: 6 }, (_, i) => {
                  const dt = new Date(Date.UTC(curYearNum, curMonthNum - 1 - (5 - i), 15));
                  const ym = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
                  return { date: ym, head: 0, pcqi: 0, total: 0 };
                });
                const fallbackYear = Array.from({ length: 5 }, (_, i) => ({
                  date: String(curYearNum - (4 - i)),
                  head: 0,
                  pcqi: 0,
                  total: 0
                }));

                const rows = chartPeriod === 'month'
                  ? (Array.isArray(dash?.monthlyActivity) && dash.monthlyActivity.length ? dash.monthlyActivity : fallbackMonth)
                  : chartPeriod === 'year'
                    ? (Array.isArray(dash?.yearlyActivity) && dash.yearlyActivity.length ? dash.yearlyActivity : fallbackYear)
                    : (Array.isArray(dash?.weeklyActivity) && dash.weeklyActivity.length ? dash.weeklyActivity : fallbackDay);

                const headSum = rows.reduce((sum, r) => sum + (r.head || 0), 0);
                const pcqiSum = rows.reduce((sum, r) => sum + (r.pcqi || 0), 0);
                const rawMax = Math.max(0, ...rows.map(r => Math.max(r.head || 0, r.pcqi || 0)));
                const chartStep = rawMax <= 4 ? 1 : rawMax <= 10 ? 2 : rawMax <= 25 ? 5 : Math.ceil(rawMax / 4 / 5) * 5;
                const chartMax = Math.max(4, Math.ceil(rawMax / (chartStep * 2)) * (chartStep * 2));
                const chartMid = Math.round(chartMax / 2);
                const activeIdx = chartActiveIdx !== null && rows[chartActiveIdx] ? chartActiveIdx : rows.length - 1;
                const activeItem = rows[activeIdx] || rows[rows.length - 1];

                const formatBucket = (key, idx) => {
                  if (chartPeriod === 'year') {
                    const yNum = Number(key);
                    const be = Number.isFinite(yNum) ? String(yNum + 543) : key;
                    const isCur = key === curYear;
                    return { sm: be, full: be, detail: isCur ? `ปี ${be} (ปีนี้)` : `ปี ${be}`, isCurrent: isCur };
                  }
                  if (chartPeriod === 'month') {
                    const y = key.slice(0, 4);
                    const m = key.slice(5, 7);
                    const mLabel = MONTH_SHORT[m] || m;
                    const be = Number(y) ? String(Number(y) + 543) : y;
                    const prevY = idx > 0 ? (rows[idx - 1]?.date || '').slice(0, 4) : y;
                    const showYr = idx === 0 || y !== prevY;
                    const isCur = key === curYm;
                    return {
                      sm: showYr ? `${mLabel}${be.slice(-2)}` : mLabel,
                      full: showYr ? `${mLabel} ${be.slice(-2)}` : mLabel,
                      detail: isCur ? `${mLabel} ${be} (เดือนนี้)` : `${mLabel} ${be}`,
                      isCurrent: isCur
                    };
                  }
                  const isToday = key === todayStr;
                  if (isToday) return { sm: 'วันนี้', full: 'วันนี้', detail: 'วันนี้', isCurrent: true };
                  if (!key || key.length < 10) return { sm: '-', full: '-', detail: '-', isCurrent: false };
                  const dayNum = Number(key.slice(8, 10));
                  const monthNum = Number(key.slice(5, 7));
                  const monthShort = MONTH_SHORT[key.slice(5, 7)] || key.slice(5, 7);
                  return {
                    sm: `${dayNum}/${monthNum}`,
                    full: `${dayNum} ${monthShort}`,
                    detail: formatThaiDate(key),
                    isCurrent: false
                  };
                };

                const activeMeta = activeItem ? formatBucket(activeItem.date, activeIdx) : { detail: '-' };
                const gridColsCls = rows.length <= 5 ? 'grid-cols-5' : rows.length === 6 ? 'grid-cols-6' : 'grid-cols-7';
                const scopeLabel = chartPeriod === 'month' ? '6 เดือนล่าสุด' : chartPeriod === 'year' ? '5 ปีล่าสุด' : '7 วันล่าสุด';

                return (
                  <section className="lg:col-span-7 rounded-2xl bg-white border border-slate-200/80 shadow-sm overflow-hidden flex flex-col">
                    <div className="shrink-0 px-3.5 h-9 sm:h-10 border-b border-slate-100 flex items-center justify-between gap-2">
                      <h3 className="text-[13px] sm:text-sm font-bold text-slate-900 truncate">ความเคลื่อนไหวล่าสุด</h3>
                      <div className="shrink-0 inline-flex items-center p-0.5 rounded-lg bg-slate-100 border border-slate-200/70 gap-0.5" role="tablist" aria-label="ช่วงเวลาแผนภูมิ">
                        {[
                          { id: 'day' as const, label: '7 วัน' },
                          { id: 'month' as const, label: 'เดือน' },
                          { id: 'year' as const, label: 'ปี' }
                        ].map(opt => {
                          const active = chartPeriod === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              role="tab"
                              aria-selected={active}
                              onClick={() => {
                                setChartPeriod(opt.id);
                                setChartActiveIdx(null);
                              }}
                              className={`px-2 sm:px-2.5 h-6 rounded-md text-[10px] sm:text-[11px] whitespace-nowrap transition-colors ${
                                active
                                  ? 'bg-white text-blue-950 font-bold shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900 font-medium'
                              }`}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="px-3 sm:px-3.5 pt-2.5 flex items-center justify-between gap-2 text-[10px] sm:text-[11px]">
                      <span className="text-slate-400 truncate">{scopeLabel} (ฉบับ)</span>
                      <div className="shrink-0 flex items-center gap-2.5 sm:gap-3 text-slate-600 tabular-nums whitespace-nowrap">
                        <span className="inline-flex items-center gap-1">
                          <span className="w-2.5 h-2.5 rounded-[3px] bg-amber-500 shrink-0" aria-hidden="true" />
                          <span>หัวหน้า</span>
                          <span className="font-bold text-slate-900">{dashLoading && !dash ? '…' : fmtNum(headSum)}</span>
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <span className="w-2.5 h-2.5 rounded-[3px] bg-sky-500 shrink-0" aria-hidden="true" />
                          <span>PCQI</span>
                          <span className="font-bold text-slate-900">{dashLoading && !dash ? '…' : fmtNum(pcqiSum)}</span>
                        </span>
                      </div>
                    </div>

                    <div className="flex-1 px-2.5 sm:px-3.5 pt-1.5 pb-2 flex flex-col justify-between min-h-[195px] sm:min-h-[220px]">
                      {dashLoading && !dash ? (
                        <div className="flex-1 flex items-end justify-between gap-2 px-4 pb-6 pt-4 animate-pulse">
                          {Array.from({ length: rows.length }, (_, i) => (
                            <div key={i} className="flex-1 flex items-end justify-center gap-1 h-32">
                              <div className="w-2.5 sm:w-3.5 rounded-t bg-amber-100" style={{ height: `${30 + ((i * 23) % 60)}%` }} />
                              <div className="w-2.5 sm:w-3.5 rounded-t bg-sky-100" style={{ height: `${25 + ((i * 31) % 65)}%` }} />
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="flex-1 flex flex-col min-h-0">
                          <div className="relative flex-1 flex items-stretch min-h-[146px] sm:min-h-[166px]">
                            {/* แกน Y ซ้าย */}
                            <div className="w-6 sm:w-7 shrink-0 flex flex-col justify-between items-end pr-1.5 pb-6 text-[9px] sm:text-[10px] text-slate-400 tabular-nums select-none">
                              <span>{fmtNum(chartMax)}</span>
                              <span>{fmtNum(chartMid)}</span>
                              <span>0</span>
                            </div>

                            {/* พื้นที่กราฟ + เส้นอ้างอิง */}
                            <div className="relative flex-1 min-w-0 flex flex-col">
                              <div className="relative flex-1">
                                {/* เส้นตารางแนวนอน */}
                                <div className="absolute inset-x-0 top-0 bottom-0 pointer-events-none flex flex-col justify-between">
                                  <div className="border-t border-dashed border-slate-100" />
                                  <div className="border-t border-dashed border-slate-100" />
                                  <div className="border-t border-slate-200/80" />
                                </div>

                                {/* คอลัมน์แท่ง */}
                                <div className={`relative z-10 h-full grid ${gridColsCls} gap-0.5 sm:gap-1.5 items-end pt-4`}>
                                  {rows.map((d, idx) => {
                                    const headVal = d.head || 0;
                                    const pcqiVal = d.pcqi || 0;
                                    const headPct = Math.round((headVal / chartMax) * 100);
                                    const pcqiPct = Math.round((pcqiVal / chartMax) * 100);
                                    const selected = idx === activeIdx;
                                    const meta = formatBucket(d.date, idx);
                                    return (
                                      <button
                                        key={d.date || idx}
                                        type="button"
                                        onMouseEnter={() => setChartActiveIdx(idx)}
                                        onFocus={() => setChartActiveIdx(idx)}
                                        onClick={() => setChartActiveIdx(idx)}
                                        title={`${meta.detail}: หัวหน้า ${fmtNum(headVal)} ฉบับ · PCQI ${fmtNum(pcqiVal)} ฉบับ`}
                                        className={`h-full rounded-t-lg px-0.5 flex items-end justify-center gap-0.5 sm:gap-1 transition-colors ${
                                          selected ? 'bg-slate-100/75' : 'hover:bg-slate-50/80'
                                        }`}
                                      >
                                        <div className="w-2.5 sm:w-3.5 md:w-4 h-full flex flex-col items-center justify-end">
                                          {headVal > 0 && (
                                            <span className="text-[9px] sm:text-[10px] font-bold text-amber-700 tabular-nums leading-none mb-0.5">
                                              {fmtNum(headVal)}
                                            </span>
                                          )}
                                          <div
                                            className={`w-full rounded-t-[3px] sm:rounded-t-[4px] transition-all duration-300 ${
                                              headVal > 0 ? 'bg-amber-500' : 'bg-slate-200/80'
                                            }`}
                                            style={{
                                              height: headVal > 0 ? `${headPct}%` : '2px',
                                              minHeight: headVal > 0 ? '4px' : '2px'
                                            }}
                                          />
                                        </div>

                                        <div className="w-2.5 sm:w-3.5 md:w-4 h-full flex flex-col items-center justify-end">
                                          {pcqiVal > 0 && (
                                            <span className="text-[9px] sm:text-[10px] font-bold text-sky-700 tabular-nums leading-none mb-0.5">
                                              {fmtNum(pcqiVal)}
                                            </span>
                                          )}
                                          <div
                                            className={`w-full rounded-t-[3px] sm:rounded-t-[4px] transition-all duration-300 ${
                                              pcqiVal > 0 ? 'bg-sky-500' : 'bg-slate-200/80'
                                            }`}
                                            style={{
                                              height: pcqiVal > 0 ? `${pcqiPct}%` : '2px',
                                              minHeight: pcqiVal > 0 ? '4px' : '2px'
                                            }}
                                          />
                                        </div>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>

                              {/* แกน X ช่วงเวลา */}
                              <div className={`h-6 grid ${gridColsCls} gap-0.5 sm:gap-1.5 items-center pt-1`}>
                                {rows.map((d, idx) => {
                                  const meta = formatBucket(d.date, idx);
                                  const selected = idx === activeIdx;
                                  return (
                                    <button
                                      key={`lbl-${d.date || idx}`}
                                      type="button"
                                      onClick={() => setChartActiveIdx(idx)}
                                      className={`text-center text-[9px] sm:text-[10px] tabular-nums truncate whitespace-nowrap leading-none py-0.5 rounded ${
                                        selected
                                          ? 'font-bold text-blue-950'
                                          : meta.isCurrent
                                            ? 'font-semibold text-slate-700'
                                            : 'text-slate-400 hover:text-slate-600'
                                      }`}
                                    >
                                      <span className="sm:hidden">{meta.sm}</span>
                                      <span className="hidden sm:inline">{meta.full}</span>
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          </div>

                          {headSum === 0 && pcqiSum === 0 && (
                            <p className="text-center text-[11px] text-slate-400 pb-1">
                              ยังไม่มีเอกสารที่เซ็นในช่วง{scopeLabel}
                            </p>
                          )}
                        </div>
                      )}
                    </div>

                    {/* แถบสรุปช่วงที่เลือก + ทางลัดเข้าหน้ารายวัน */}
                    <div className="shrink-0 px-3.5 py-2 border-t border-slate-100 bg-slate-50/60 flex items-center justify-between gap-2 text-[11px]">
                      <div className="min-w-0 flex items-center gap-1.5 text-slate-600 truncate tabular-nums">
                        <span className="font-semibold text-slate-800 shrink-0">{activeMeta.detail}</span>
                        <span aria-hidden="true">·</span>
                        <span className="truncate">
                          หัวหน้า <strong className="text-amber-800">{fmtNum(activeItem?.head ?? 0)}</strong> · PCQI <strong className="text-sky-800">{fmtNum(activeItem?.pcqi ?? 0)}</strong> ฉบับ
                        </span>
                      </div>
                      {activeItem?.date && (
                        <button
                          type="button"
                          onClick={() => {
                            if (chartPeriod === 'day') {
                              selectDailyDate(activeItem.date);
                            } else if (chartPeriod === 'month') {
                              setDailyYear(activeItem.date.slice(0, 4));
                              setDailyMonth(activeItem.date.slice(5, 7));
                              loadDaily(dailyDate);
                            } else {
                              setDailyYear(activeItem.date);
                              setDailyMonth('');
                              loadDaily(dailyDate);
                            }
                            setTab('daily');
                          }}
                          className="shrink-0 text-[11px] font-semibold text-blue-900 hover:text-blue-950 hover:underline whitespace-nowrap"
                        >
                          ดูรายวัน ›
                        </button>
                      )}
                    </div>
                  </section>
                );
              })()}

              {/* ประวัติการเซ็นล่าสุด */}
              <section className="lg:col-span-5 rounded-2xl bg-white border border-slate-200/80 shadow-sm overflow-hidden flex flex-col">
                <div className="shrink-0 px-3.5 h-9 sm:h-10 border-b border-slate-100 flex items-center justify-between gap-2">
                  <h3 className="text-[13px] sm:text-sm font-bold text-slate-900 truncate">การเซ็นล่าสุด</h3>
                  <span className="shrink-0 text-[10px] sm:text-[11px] text-slate-400 whitespace-nowrap">
                    เฉพาะของคุณ
                  </span>
                </div>

                <div className="max-h-[270px] lg:max-h-[305px] overflow-y-auto thin-scroll divide-y divide-slate-100 flex-1">
                  {dashLoading && !dash ? (
                    <div className="divide-y divide-slate-100">
                      {Array.from({ length: 5 }, (_, i) => (
                        <div key={i} className="px-3.5 py-2.5 flex items-center gap-2.5 animate-pulse">
                          <div className="w-7 h-7 rounded-lg bg-slate-100 shrink-0" />
                          <div className="flex-1 space-y-1.5">
                            <div className="h-3 rounded bg-slate-100" style={{ width: `${55 + (i % 3) * 14}%` }} />
                            <div className="h-2.5 rounded bg-slate-100" style={{ width: '40%' }} />
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : dash?.recent?.length ? dash.recent.map((r, i) => {
                    const pagesList = Array.isArray(r.pages) && r.pages.length ? r.pages : [r.page];
                    const pagesText = pagesList.length > 3
                      ? `${pagesList.length} หน้า`
                      : `หน้า ${pagesList.join(', ')}`;
                    const statusText = r.doc_status === 'completed'
                      ? { label: 'อนุมัติครบ', cls: 'text-emerald-700' }
                      : r.doc_status === 'rejected'
                        ? { label: 'ไม่อนุมัติ', cls: 'text-rose-600' }
                        : { label: 'รอเซ็นต่อ', cls: 'text-amber-700' };
                    return (
                      <button
                        key={`${r.file_id}-${r.role}-${r.signed_at}-${i}`}
                        type="button"
                        onClick={() => {
                          setDailyStatusFilter('all');
                          setDailyQuery(r.file_name || '');
                          if (r.doc_date) selectDailyDate(r.doc_date);
                          else loadDaily(dailyDate);
                          setTab('daily');
                        }}
                        className="w-full text-left px-3 sm:px-3.5 py-2 hover:bg-blue-50/50 active:bg-blue-100/50 flex items-center justify-between gap-2.5 transition-colors"
                      >
                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                          <span className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-rose-50 text-rose-600 border border-rose-100 text-[9px] font-bold tracking-tight shrink-0">
                            PDF
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-semibold text-slate-800 truncate leading-snug" title={r.file_name || r.name}>
                              {r.file_name || r.name}
                            </p>
                            <p className="text-[10px] text-slate-500 leading-tight mt-0.5 truncate flex items-center gap-1">
                              <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                r.role === 'HEAD' ? 'bg-amber-500' : 'bg-sky-500'
                              }`} aria-hidden="true" />
                              <span className="truncate">
                                {ROLES[r.role] || r.role} · {pagesText}{r.folder_path ? ` · ${r.folder_path}` : ''}
                              </span>
                            </p>
                          </div>
                        </div>
                        <div className="shrink-0 text-right tabular-nums">
                          <p className={`text-[10px] font-semibold leading-tight ${statusText.cls}`}>
                            {statusText.label}
                          </p>
                          <p className="text-[10px] text-slate-400 leading-tight mt-0.5 whitespace-nowrap">
                            {new Date(r.signed_at).toLocaleString('th-TH', {
                              day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit'
                            })}
                          </p>
                        </div>
                      </button>
                    );
                  }) : (
                    <div className="p-6 text-center text-xs text-slate-400">
                      ยังไม่มีประวัติการเซ็น
                    </div>
                  )}
                </div>
              </section>
            </div>
          </div>

          {msg && (
            <div className="fixed bottom-16 sm:bottom-5 left-1/2 -translate-x-1/2 z-30 px-3 w-full max-w-md flex justify-center pointer-events-none">
              <div role="status" className="pointer-events-auto text-xs font-medium text-white bg-blue-950/92 backdrop-blur-md border border-blue-950 rounded-full shadow-lg px-3.5 py-1.5 flex items-center gap-2.5">
                <span>{msg}</span>
                <button className="text-blue-200 hover:text-white font-semibold leading-none" onClick={() => setMsg('')} aria-label="ปิดแจ้งเตือน">×</button>
              </div>
            </div>
          )}
        </main>
      )}

      <div className={tab === 'batch' ? 'flex-1 min-h-0 flex flex-col overflow-hidden' : 'hidden'}>
        <Suspense fallback={<div className="flex-1 grid place-items-center text-xs text-slate-500">กำลังโหลดหน้าเซ็นเอกสาร…</div>}>
          <Signer
            key={user.username}
            embedded
            files={selectedBatch}
            focusFileId={focusFileId}
            folderId={folderId || 'root'}
            user={user}
            onUserUpdate={updateUser}
            onImportFiles={importLocalPdfs}
            onRemoveFile={removeBatchItem}
            onPickDrive={() => { setSelectMode(true); setTab('docs'); }}
            onClearFiles={() => { setSelectedBatch([]); setFocusFileId(null); }}
            onClose={m => {
              setSelectedBatch([]);
              setFocusFileId(null);
              setSelectMode(false);
              loadDashboard(true);
              load(folderId).then(() => m && setMsg(m));
            }}
          />
        </Suspense>
      </div>

      {tab === 'daily' && (() => {
        const allDates = allDailyDates;
        const filteredDates = filteredDailyDates;

        // จัดกลุ่มวันที่ตาม ปี -> เดือน (กระชับ เรียบร้อย และย่อ/ขยายแยกปีหรือเดือนได้)
        const yearBuckets = new Map();
        for (const d of filteredDates) {
          const year = d.date.slice(0, 4);
          const month = d.date.slice(5, 7);
          const ym = d.date.slice(0, 7);
          if (!yearBuckets.has(year)) {
            yearBuckets.set(year, { key: `year:${year}`, year, total: 0, signed: 0, rejected: 0, monthMap: new Map() });
          }
          const yb = yearBuckets.get(year);
          yb.total += d.total;
          yb.signed += d.signedCount;
          yb.rejected += d.rejectedCount;
          if (!yb.monthMap.has(ym)) {
            yb.monthMap.set(ym, { key: `month:${ym}`, year, month, total: 0, signed: 0, rejected: 0, days: [] });
          }
          const mb = yb.monthMap.get(ym);
          mb.total += d.total;
          mb.signed += d.signedCount;
          mb.rejected += d.rejectedCount;
          mb.days.push(d);
        }
        const dailyYearGroups = [...yearBuckets.values()]
          .sort((a, b) => b.year.localeCompare(a.year))
          .map(yb => ({
            ...yb,
            months: [...yb.monthMap.values()].sort((a, b) => b.month.localeCompare(a.month))
          }));
        const allPeriodKeys = dailyYearGroups.flatMap(yg => [yg.key, ...yg.months.map(m => m.key)]);
        const allPeriodsCollapsed = allPeriodKeys.length > 0 && dailyYearGroups.every(yg => !!dailyCollapsedPeriods[yg.key]);
        const toggleAllPeriods = () => {
          if (allPeriodsCollapsed) {
            setDailyCollapsedPeriods({});
          } else {
            const next = {};
            for (const yg of dailyYearGroups) next[yg.key] = true;
            setDailyCollapsedPeriods(next);
          }
        };

        const toggleDocGroup = key => {
          setDailyCollapsedGroups(prev => ({ ...prev, [key]: !prev[key] }));
        };

        const togglePeriod = key => {
          setDailyCollapsedPeriods(prev => ({ ...prev, [key]: !prev[key] }));
        };

        const docGroups = (() => {
          if (!visibleDayItems.length || dailyGroupBy === 'none') return [];
          if (dailyGroupBy === 'status') {
            const defs = [
              { id: 'unsigned', label: 'ยังไม่มีใครเซ็น', dot: 'bg-slate-400' },
              { id: 'wait_head', label: 'รอหัวหน้าเซ็น', dot: 'bg-amber-500' },
              { id: 'wait_pcqi', label: 'รอ PCQI เซ็น', dot: 'bg-sky-500' },
              { id: 'completed', label: 'อนุมัติครบ', dot: 'bg-emerald-500' },
              { id: 'rejected', label: 'ไม่อนุมัติ', dot: 'bg-rose-500' }
            ];
            const buckets = new Map(defs.map(def => [def.id, { ...def, key: `status:${def.id}`, files: [], signedCount: 0, rejectedCount: 0 }]));
            for (const f of visibleDayItems) {
              const roleSet = new Set(f.roles || []);
              let bucketId = 'unsigned';
              if (f.status === 'rejected') bucketId = 'rejected';
              else if (f.status === 'completed') bucketId = 'completed';
              else if (roleSet.has('HEAD') && !roleSet.has('PCQI')) bucketId = 'wait_pcqi';
              else if (!roleSet.has('HEAD') && roleSet.has('PCQI')) bucketId = 'wait_head';
              const b = buckets.get(bucketId);
              b.files.push(f);
              if (f.status === 'completed') b.signedCount++;
              if (f.status === 'rejected') b.rejectedCount++;
            }
            return defs.map(def => buckets.get(def.id)).filter(g => g.files.length > 0);
          }

          const map = new Map();
          for (const f of visibleDayItems) {
            const label = f.folderPath || 'โฟลเดอร์หลัก (PDF)';
            const key = `folder:${label}`;
            if (!map.has(key)) map.set(key, { key, label, files: [], signedCount: 0, rejectedCount: 0, isFolder: true });
            const g = map.get(key);
            g.files.push(f);
            if (f.status === 'completed') g.signedCount++;
            if (f.status === 'rejected') g.rejectedCount++;
          }
          return [...map.values()].sort((a, b) => a.label.localeCompare(b.label, 'th'));
        })();

        const allGroupsCollapsed = docGroups.length > 0 && docGroups.every(g => !!dailyCollapsedGroups[g.key]);
        const toggleAllGroups = () => {
          const next = {};
          if (!allGroupsCollapsed) {
            for (const g of docGroups) next[g.key] = true;
          }
          setDailyCollapsedGroups(next);
        };

        const selectedIdSet = new Set(selectedBatch.map(x => x.id));

        const toggleDailyGroupFiles = files => {
          const signable = files.filter(isSignableDaily);
          if (!signable.length) return;
          const allSelected = signable.every(f => selectedIdSet.has(f.id));
          if (allSelected) {
            const removeIds = new Set(signable.map(f => f.id));
            setSelectedBatch(prev => prev.filter(x => !removeIds.has(x.id)));
          } else {
            selectFirstN(signable, signable.length);
          }
        };

        const renderDailyFileRow = f => {
          const uniqueRoles = [...new Set(f.roles || [])];
          const signable = isSignableDaily(f);
          const checked = selectedIdSet.has(f.id);
          return (
            <button
              key={f.id}
              type="button"
              onClick={() => (dailySelectMode && signable ? toggleBatchFile(f) : handleFileClick(f))}
              className={`w-full text-left px-2.5 sm:px-3 py-1.5 sm:py-2 flex items-center gap-2.5 transition-colors ${
                checked
                  ? 'bg-blue-50/90 ring-1 ring-inset ring-blue-300'
                  : dailySelectMode && !signable
                    ? 'opacity-55 hover:bg-slate-50'
                    : 'hover:bg-blue-50/60 active:bg-blue-100/70'
              }`}
            >
              {dailySelectMode && (
                signable ? (
                  <input
                    type="checkbox"
                    readOnly
                    checked={checked}
                    aria-label={`เลือก ${f.name}`}
                    className="accent-blue-900 w-4 h-4 shrink-0 pointer-events-none"
                  />
                ) : (
                  <span className="w-4 h-4 shrink-0" aria-hidden="true" />
                )
              )}
              <span className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-rose-50 text-rose-600 border border-rose-100 text-[9px] font-bold tracking-tight shrink-0">
                PDF
              </span>
              <div className="flex-1 min-w-0 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-0.5 sm:gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-medium text-slate-800 truncate leading-snug" title={f.name}>{f.name}</p>
                  {dailyGroupBy !== 'folder' && f.folderPath && (
                    <p className="text-[10px] text-slate-400 truncate leading-tight" title={f.folderPath}>{f.folderPath}</p>
                  )}
                </div>
                <div className="flex flex-wrap sm:flex-nowrap items-center gap-1 shrink-0">
                  {!dailySelectMode && checked && (
                    <span className="inline-flex items-center rounded-md bg-blue-900 px-1.5 py-0.5 text-[10px] font-semibold text-white whitespace-nowrap">
                      เลือกแล้ว
                    </span>
                  )}
                  {f.status === 'rejected' ? (
                    <span className="inline-flex items-center rounded-md bg-rose-50 border border-rose-200/80 px-1.5 py-0.5 text-[10px] font-medium text-rose-700 whitespace-nowrap">
                      ไม่อนุมัติ
                    </span>
                  ) : f.status === 'completed' ? (
                    <span className="inline-flex items-center rounded-md bg-emerald-50 border border-emerald-200/80 px-1.5 py-0.5 text-[10px] font-medium text-emerald-800 whitespace-nowrap">
                      อนุมัติครบ
                    </span>
                  ) : (
                    <>
                      {!uniqueRoles.includes('HEAD') && (
                        <span className="inline-flex items-center rounded-md bg-amber-50 border border-amber-200/70 px-1.5 py-0.5 text-[10px] font-medium text-amber-800 whitespace-nowrap">
                          รอหัวหน้า
                        </span>
                      )}
                      {!uniqueRoles.includes('PCQI') && (
                        <span className="inline-flex items-center rounded-md bg-sky-50 border border-sky-200/70 px-1.5 py-0.5 text-[10px] font-medium text-sky-800 whitespace-nowrap">
                          รอ PCQI
                        </span>
                      )}
                    </>
                  )}
                </div>
              </div>
              {!dailySelectMode && <ChevronRight />}
            </button>
          );
        };

        const shortDayLabel = dateStr => {
          if (!dateStr || dateStr.length < 10) return dateStr || '-';
          const day = Number(dateStr.slice(8, 10));
          const month = MONTH_SHORT[dateStr.slice(5, 7)] || dateStr.slice(5, 7);
          return `${day} ${month}`;
        };

        const shortYearLabel = yearStr => {
          const y = Number(yearStr);
          if (!Number.isFinite(y) || !y) return yearStr || '-';
          return String(y + 543);
        };

        const shortYear2 = yearStr => shortYearLabel(yearStr).slice(-2);

        const shortDateWithYear = dateStr => {
          if (!dateStr || dateStr.length < 10) return dateStr || '-';
          return `${shortDayLabel(dateStr)} ${shortYear2(dateStr.slice(0, 4))}`;
        };

        return (
          <main className="flex-1 min-h-0 w-full max-w-6xl mx-auto px-3 sm:px-5 py-2.5 sm:py-3 flex flex-col overflow-hidden">
            {/* การ์ดเดียวรวมทุกส่วนของหน้ารายวัน: แถบวันที่ + แผงตัวกรอง (เปิดจากแถบบน) + แถบวัน (คอม) + รายการเอกสาร */}
            <section className="flex-1 min-h-0 rounded-2xl bg-white border border-slate-200/80 shadow-sm overflow-hidden flex flex-col">
              {/* ส่วนหัวรวม: แถบวันที่ 1 แถวคงที่ + แผงตัวกรอง (รูปแบบเดียวกับหน้าเอกสาร) */}
              <div className="shrink-0 border-b border-slate-100 bg-slate-50/75">
                <div className="px-2.5 sm:px-3 h-10 flex items-center justify-between gap-2 min-w-0">
                  <div className="flex items-center gap-1.5 min-w-0 flex-1">
                    <div className="inline-flex items-center gap-1 min-w-0">
                      <button
                        type="button"
                        disabled={activeDailyDateIdx < 0 || activeDailyDateIdx + 1 >= filteredDailyDates.length}
                        onClick={goOlderDay}
                        title="วันก่อนหน้า"
                        aria-label="วันก่อนหน้า"
                        className="lg:hidden w-6 h-6 rounded-md border border-slate-200 bg-white hover:bg-blue-50 hover:border-blue-200 hover:text-blue-950 grid place-items-center text-slate-600 disabled:opacity-30 shrink-0 transition-colors"
                      >
                        ‹
                      </button>
                      <label className="relative inline-flex items-center gap-1 px-1 h-6 rounded-md hover:bg-white/80 cursor-pointer lg:cursor-default min-w-0">
                        <span className="text-xs sm:text-sm font-bold text-slate-800 truncate">
                          {formatThaiDate(activeDailyDate)}
                        </span>
                        <span className="lg:hidden text-[10px] text-slate-400">▾</span>
                        <input
                          type="date"
                          aria-label="เลือกวันที่"
                          value={activeDailyDate}
                          onChange={e => selectDailyDate(e.target.value)}
                          className="lg:hidden absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                        />
                      </label>
                      <button
                        type="button"
                        disabled={activeDailyDateIdx <= 0}
                        onClick={goNewerDay}
                        title="วันถัดไป"
                        aria-label="วันถัดไป"
                        className="lg:hidden w-6 h-6 rounded-md border border-slate-200 bg-white hover:bg-blue-50 hover:border-blue-200 hover:text-blue-950 grid place-items-center text-slate-600 disabled:opacity-30 shrink-0 transition-colors"
                      >
                        ›
                      </button>
                      <button
                        type="button"
                        onClick={() => selectDailyDate(todayBangkok())}
                        className="lg:hidden shrink-0 rounded-md border border-sky-200 bg-sky-50 hover:bg-sky-100 px-1.5 h-6 text-[10px] font-semibold text-sky-800 whitespace-nowrap"
                      >
                        วันนี้
                      </button>
                    </div>
                    <span className="text-[11px] font-semibold text-slate-400 tabular-nums shrink-0">
                      · {fmtNum(visibleDayItems.length)}
                    </span>
                  </div>
                </div>

                {/* แผงตัวกรองทั้งหมด (รูปแบบเดียวกับหน้าเอกสารทุกประการ) */}
                {dailyFilterOpen && (
                  <div className="px-2.5 sm:px-3 py-2 border-t border-slate-200/70 bg-white space-y-2">
                    {/* 1. แถบสถานะ 5 ปุ่ม */}
                    <div className="grid grid-cols-5 sm:inline-flex items-center p-0.5 rounded-xl bg-slate-100/90 border border-slate-200/70 gap-0.5 w-full sm:w-auto" role="radiogroup" aria-label="กรองสถานะรายวัน">
                      {STATUS_OPTIONS.map(opt => {
                        const active = dailyStatusFilter === opt.id;
                        const count = opt.id in dayStats ? dayStats[opt.id] : 0;
                        const shortLabel =
                          opt.id === 'wait_head'
                            ? 'หัวหน้า'
                            : opt.id === 'wait_pcqi'
                              ? 'PCQI'
                              : opt.id === 'completed'
                                ? 'ครบ'
                                : opt.id === 'rejected'
                                  ? 'ไม่ผ่าน'
                                  : 'ทั้งหมด';
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            role="radio"
                            aria-checked={active}
                            onClick={() => setDailyStatusFilter(opt.id)}
                            title={`${opt.label} (${fmtNum(count)})`}
                            className={`inline-flex items-center justify-center gap-0.5 sm:gap-1 rounded-[9px] border px-1 sm:px-2.5 h-7 text-[10px] sm:text-[11px] font-medium tabular-nums whitespace-nowrap min-w-0 transition-colors ${
                              active
                                ? `${opt.active} shadow-sm`
                                : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-white/70'
                            }`}
                          >
                            <span className="sm:hidden truncate">{shortLabel}</span>
                            <span className="hidden sm:inline">{opt.label}</span>
                            <span className={`text-[9px] sm:text-[10px] font-bold tabular-nums shrink-0 ${active ? 'text-white/90' : 'text-slate-400'}`}>
                              {fmtNum(count)}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    {/* 2. ค้นหา + จัดกลุ่ม + ปี + เดือน (โครงสร้างเดียวกับหน้าเอกสาร) */}
                    <div className="flex flex-col sm:flex-row sm:items-center gap-1.5">
                      <div className="relative flex-1 min-w-0">
                        <span className="absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none">
                          <SearchIcon />
                        </span>
                        <input
                          value={dailyQuery}
                          onChange={e => setDailyQuery(e.target.value)}
                          placeholder="ค้นหาชื่อไฟล์หรือโฟลเดอร์…"
                          className="w-full rounded-lg border border-slate-200 bg-slate-50/80 focus:bg-white pl-7 pr-6 h-8 text-[11px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-800/20 focus:border-blue-800"
                        />
                        {dailyQuery && (
                          <button
                            type="button"
                            onClick={() => setDailyQuery('')}
                            aria-label="ล้างคำค้นหา"
                            className="absolute right-1 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 text-xs px-1"
                          >
                            ×
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-3 sm:flex items-center gap-1 shrink-0">
                        <select
                          aria-label="จัดกลุ่มเอกสาร"
                          value={dailyGroupBy}
                          onChange={e => setDailyGroupBy(e.target.value)}
                          className="min-w-0 sm:min-w-[96px] rounded-lg border border-slate-200 bg-slate-50/70 px-1.5 sm:px-2 h-8 text-[10px] sm:text-[11px] text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-800/20"
                        >
                          <option value="folder">กลุ่ม: โฟลเดอร์</option>
                          <option value="status">กลุ่ม: สถานะ</option>
                          <option value="none">ไม่จัดกลุ่ม</option>
                        </select>
                        <select
                          aria-label="กรองตามปี"
                          value={dailyYear}
                          onChange={e => handleDailyYearChange(e.target.value)}
                          className="min-w-0 sm:min-w-[74px] rounded-lg border border-slate-200 bg-slate-50/70 px-1.5 sm:px-2 h-8 text-[10px] sm:text-[11px] text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-800/20"
                        >
                          <option value="">ทุกปี</option>
                          {dailyYears.map(y => (
                            <option key={y} value={y}>{Number(y) + 543}</option>
                          ))}
                        </select>
                        <select
                          aria-label="กรองตามเดือน"
                          value={dailyMonth}
                          onChange={e => handleDailyMonthChange(e.target.value)}
                          className="min-w-0 sm:min-w-[82px] rounded-lg border border-slate-200 bg-slate-50/70 px-1.5 sm:px-2 h-8 text-[10px] sm:text-[11px] text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-800/20"
                        >
                          <option value="">ทุกเดือน</option>
                          {MONTHS.filter(([m]) => !dailyYear || monthsInSelectedYear.includes(m)).map(([m, label]) => (
                            <option key={m} value={m}>{label}</option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* เนื้อหาหลักภายในกล่องเดียวกัน: แถบวัน (คอม) + รายการเอกสาร */}
              <div className="flex-1 min-h-0 flex overflow-hidden">
                <aside className="hidden lg:flex lg:flex-col w-56 xl:w-60 shrink-0 border-r border-slate-100 bg-white overflow-hidden">
                  <div className="px-3 py-2 border-b border-slate-100 bg-slate-50/50 flex items-center justify-between gap-1.5 shrink-0">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-xs font-bold text-slate-800 truncate">วันที่ทั้งหมด</span>
                      <span className="text-[10px] font-bold text-slate-600 bg-white border border-slate-200/80 rounded-full px-1.5 py-0 leading-[16px] tabular-nums shrink-0">
                        {fmtNum(filteredDates.length)} วัน
                      </span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => selectDailyDate(todayBangkok())}
                        className="text-[10px] font-semibold text-sky-800 bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded px-1.5 py-0.5 transition-colors"
                      >
                        วันนี้
                      </button>
                      {dailyYearGroups.length > 0 && (
                        <button
                          type="button"
                          onClick={toggleAllPeriods}
                          className="text-[10px] font-medium text-blue-900 hover:text-blue-950 hover:bg-blue-100/70 rounded px-1.5 py-0.5 transition-colors"
                        >
                          {allPeriodsCollapsed ? 'ขยาย' : 'ย่อ'}
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="flex-1 min-h-0 overflow-y-auto thin-scroll p-2 space-y-1.5">
                    {dailyLoading && !allDates.length ? (
                      <div className="space-y-1.5 p-1">
                        {Array.from({ length: 4 }, (_, i) => (
                          <div key={i} className="h-7 rounded-lg bg-slate-100 animate-pulse" />
                        ))}
                      </div>
                    ) : dailyYearGroups.length === 0 ? (
                      <p className="p-4 text-center text-xs text-slate-400">ไม่พบข้อมูลในช่วงที่เลือก</p>
                    ) : dailyYearGroups.map(yg => {
                      const yearCollapsed = !!dailyCollapsedPeriods[yg.key];
                      return (
                        <div key={yg.key} className="space-y-1">
                          <button
                            type="button"
                            onClick={() => togglePeriod(yg.key)}
                            className="w-full px-2 py-1 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200/70 flex items-center justify-between gap-1.5 text-left transition-colors"
                          >
                            <span className="text-[11px] font-bold text-slate-800 flex items-center gap-1">
                              <span className="text-[9px] text-slate-400">{yearCollapsed ? '▸' : '▾'}</span>
                              <span>ปี {shortYearLabel(yg.year)}</span>
                            </span>
                            <div className="flex items-center gap-1 text-[10px] font-semibold tabular-nums shrink-0">
                              <span className="text-slate-400">{yg.months.length} ด.</span>
                              <span className="px-1.5 rounded bg-white border border-slate-200/80 text-slate-700">
                                {fmtNum(yg.total)}
                              </span>
                            </div>
                          </button>
                          {!yearCollapsed && (
                            <div className="ml-1.5 pl-2 border-l border-slate-200/80 space-y-1.5 pt-0.5">
                              {yg.months.map(mg => {
                                const monthCollapsed = !!dailyCollapsedPeriods[mg.key];
                                return (
                                  <div key={mg.key} className="space-y-1">
                                    <button
                                      type="button"
                                      onClick={() => togglePeriod(mg.key)}
                                      className="w-full px-1.5 py-0.5 rounded-md hover:bg-blue-50/70 flex items-center justify-between gap-1 text-left transition-colors"
                                    >
                                      <span className="text-[11px] font-bold text-blue-950 flex items-center gap-1 truncate">
                                        <span className="text-[9px] text-blue-600">{monthCollapsed ? '▸' : '▾'}</span>
                                        <span>{MONTH_SHORT[mg.month] || mg.month}</span>
                                        <span className="text-[10px] font-normal text-slate-400">({mg.days.length})</span>
                                      </span>
                                      <div className="flex items-center gap-1 text-[10px] font-semibold tabular-nums shrink-0">
                                        {mg.signed > 0 && <span className="text-emerald-700">✓{fmtNum(mg.signed)}</span>}
                                        {mg.rejected > 0 && <span className="text-rose-600">×{fmtNum(mg.rejected)}</span>}
                                        <span className="text-slate-500">{fmtNum(mg.total)}</span>
                                      </div>
                                    </button>
                                    {!monthCollapsed && (
                                      <div className="grid grid-cols-2 gap-1">
                                        {mg.days.map(d => {
                                          const active = activeDailyDate === d.date;
                                          const allDone = d.total > 0 && d.signedCount >= d.total && d.rejectedCount === 0;
                                          const dotCls = active
                                            ? 'bg-white'
                                            : d.rejectedCount > 0
                                              ? 'bg-rose-500'
                                              : allDone
                                                ? 'bg-emerald-500'
                                                : 'bg-amber-400';
                                          const tooltip = `${shortDateWithYear(d.date)} · รวม ${fmtNum(d.total)}${d.signedCount > 0 ? ` · อนุมัติครบ ${fmtNum(d.signedCount)}` : ''}${d.rejectedCount > 0 ? ` · ไม่อนุมัติ ${fmtNum(d.rejectedCount)}` : ''}`;
                                          return (
                                            <button
                                              key={d.date}
                                              type="button"
                                              onClick={() => selectDailyDate(d.date)}
                                              title={tooltip}
                                              className={`rounded-lg border px-1.5 h-[26px] flex items-center justify-between gap-1 text-[11px] tabular-nums transition-colors ${
                                                active
                                                  ? 'bg-blue-900 text-white border-blue-900 font-semibold shadow-sm'
                                                  : 'bg-slate-50/60 hover:bg-blue-50 border-slate-200/70 hover:border-blue-200 text-slate-700'
                                              }`}
                                            >
                                              <span className="flex items-center gap-1 min-w-0">
                                                <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotCls}`} aria-hidden="true" />
                                                <span className="truncate">{shortDayLabel(d.date)}</span>
                                              </span>
                                              <span className={`text-[10px] font-bold shrink-0 ${active ? 'text-blue-100' : 'text-slate-500'}`}>
                                                {fmtNum(d.total)}
                                              </span>
                                            </button>
                                          );
                                        })}
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                  <div className="px-3 py-1.5 border-t border-slate-100 bg-slate-50/70 flex items-center justify-between text-[10px] text-slate-500 shrink-0">
                    <span className="inline-flex items-center gap-1"><span className="w-1.5 h-1.5 rounded-full bg-amber-400" />รอ</span>
                    <span className="inline-flex items-center gap-1"><span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />ครบ</span>
                    <span className="inline-flex items-center gap-1"><span className="w-1.5 h-1.5 rounded-full bg-rose-500" />ไม่ผ่าน</span>
                  </div>
                </aside>

                {/* รายการเอกสารในวันที่เลือก */}
                <div className="flex-1 min-w-0 flex flex-col min-h-0 overflow-hidden">

                {(dailySelectMode || selectedBatch.length > 0) && (
                  <div className="shrink-0 flex items-center gap-2 px-2.5 sm:px-3 h-10 border-b border-blue-100 bg-blue-50/55">
                    {dailySelectMode ? (
                      <div className="flex-1 min-w-0 flex items-center gap-1 overflow-x-auto thin-scroll">
                        <span className="text-[11px] font-medium text-slate-500 shrink-0 mr-0.5">เลือก:</span>
                        {[5, 10, 20].map(n => (
                          <button
                            key={n}
                            type="button"
                            disabled={signableVisibleItems.length === 0}
                            onClick={() => selectFirstN(signableVisibleItems, n)}
                            className="w-7 h-7 rounded-lg border border-slate-200 bg-white hover:bg-blue-50 hover:border-blue-300 hover:text-blue-950 text-[11px] font-medium whitespace-nowrap tabular-nums disabled:opacity-40 transition-colors shrink-0"
                          >
                            {n}
                          </button>
                        ))}
                        <button
                          type="button"
                          disabled={signableVisibleItems.length === 0}
                          onClick={() => selectFirstN(signableVisibleItems, signableVisibleItems.length)}
                          className="shrink-0 rounded-lg border border-slate-200 bg-white hover:bg-blue-50 hover:border-blue-300 hover:text-blue-950 px-2 h-7 text-[11px] font-medium whitespace-nowrap tabular-nums disabled:opacity-40 transition-colors"
                        >
                          ทั้งหมด ({fmtNum(signableVisibleItems.length)})
                        </button>
                        <button
                          type="button"
                          disabled={!selectedBatch.length}
                          onClick={() => setSelectedBatch([])}
                          className="shrink-0 rounded-lg border border-slate-200 bg-white hover:bg-rose-50 hover:border-rose-200 hover:text-rose-600 px-2 h-7 text-[11px] text-slate-500 disabled:opacity-35 whitespace-nowrap transition-colors"
                        >
                          ล้าง
                        </button>
                      </div>
                    ) : (
                      <div className="flex-1 min-w-0 flex items-center gap-1.5">
                        <span className="text-[11px] font-medium text-blue-950 truncate tabular-nums">
                          เลือกไว้ {fmtNum(selectedBatch.length)}/{fmtNum(MAX_BATCH)} ไฟล์
                        </span>
                        <button
                          type="button"
                          onClick={() => setSelectedBatch([])}
                          className="shrink-0 rounded-lg border border-slate-200 bg-white hover:bg-rose-50 hover:border-rose-200 hover:text-rose-600 px-2 h-7 text-[11px] text-slate-500 whitespace-nowrap transition-colors"
                        >
                          ล้าง
                        </button>
                      </div>
                    )}
                    <button
                      type="button"
                      disabled={!selectedBatch.length}
                      onClick={() => {
                        setDailySelectMode(false);
                        setSelectMode(false);
                        setTab('batch');
                      }}
                      className="shrink-0 w-[86px] sm:w-[116px] inline-flex items-center justify-center rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white h-7 text-[11px] font-semibold disabled:opacity-40 shadow-sm whitespace-nowrap tabular-nums transition-colors"
                    >
                      <span className="sm:hidden">เซ็น ({fmtNum(selectedBatch.length)})</span>
                      <span className="hidden sm:inline">เซ็น ({fmtNum(selectedBatch.length)}/{fmtNum(MAX_BATCH)})</span>
                    </button>
                  </div>
                )}

                <div className="flex-1 min-h-0 overflow-y-auto thin-scroll">
                  {dailyLoading ? (
                    <div className="p-2.5 sm:p-3 space-y-2">
                      <div className="flex items-center justify-center gap-2 py-1 text-xs font-medium text-blue-900">
                        <RefreshIcon spin />
                        <span>กำลังโหลดรายการเอกสาร…</span>
                      </div>
                      <div className="rounded-xl border border-slate-100 divide-y divide-slate-100 overflow-hidden">
                        {Array.from({ length: 5 }, (_, i) => (
                          <div key={i} className="flex items-center gap-2.5 px-3 py-2 animate-pulse">
                            <div className="w-7 h-7 rounded-lg bg-slate-200/80 shrink-0" />
                            <div className="h-3.5 rounded-md bg-slate-200/80 flex-1" style={{ maxWidth: `${45 + (i % 3) * 18}%` }} />
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : visibleDayItems.length === 0 ? (
                    <div className="py-10 px-4 flex flex-col items-center justify-center gap-2 text-center">
                      <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-400 grid place-items-center">
                        <FolderIcon />
                      </div>
                      <p className="text-sm font-medium text-slate-600">
                        {dayItems.length === 0 ? 'ไม่มีเอกสารในวันที่เลือก' : 'ไม่พบเอกสารตามตัวกรองที่เลือก'}
                      </p>
                      {(dailyQuery || dailyStatusFilter !== 'all') && (
                        <div className="mt-1 flex items-center gap-2">
                          {dailyQuery && (
                            <button
                              type="button"
                              onClick={() => setDailyQuery('')}
                              className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 px-3 h-8 text-xs font-medium transition-colors"
                            >
                              ล้างคำค้นหา
                            </button>
                          )}
                          {dailyStatusFilter !== 'all' && (
                            <button
                              type="button"
                              onClick={() => setDailyStatusFilter('all')}
                              className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 px-3 h-8 text-xs font-medium transition-colors"
                            >
                              ดูทั้งหมด ({fmtNum(dayStats.all)})
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  ) : dailyGroupBy === 'none' ? (
                    <div className="divide-y divide-slate-100">
                      {visibleDayItems.map(renderDailyFileRow)}
                    </div>
                  ) : (
                    <div className="p-2 sm:p-2.5 space-y-1.5">
                      {docGroups.length > 1 && (
                        <div className="flex items-center justify-between px-0.5">
                          <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
                            {fmtNum(docGroups.length)} กลุ่ม
                          </span>
                          <button
                            type="button"
                            onClick={toggleAllGroups}
                            className="text-[11px] font-medium text-blue-900 hover:text-blue-950 px-1.5 py-0.5 rounded hover:bg-blue-50 transition-colors"
                          >
                            {allGroupsCollapsed ? 'ขยายทั้งหมด' : 'ย่อทั้งหมด'}
                          </button>
                        </div>
                      )}
                      {docGroups.map(g => {
                        const collapsed = !!dailyCollapsedGroups[g.key];
                        const groupSignable = g.files.filter(isSignableDaily);
                        const groupSelectedCount = groupSignable.filter(f => selectedIdSet.has(f.id)).length;
                        const groupAllSelected = groupSignable.length > 0 && groupSelectedCount === groupSignable.length;
                        const groupSomeSelected = groupSelectedCount > 0 && !groupAllSelected;
                        return (
                          <div key={g.key} className="rounded-xl border border-slate-200/80 overflow-hidden bg-white">
                            <div className="w-full px-2.5 py-1.5 bg-slate-50/85 hover:bg-slate-100/80 flex items-center justify-between gap-2 transition-colors">
                              <div className="flex-1 min-w-0 flex items-center gap-2">
                                {dailySelectMode && (
                                  groupSignable.length > 0 ? (
                                    <input
                                      type="checkbox"
                                      checked={groupAllSelected}
                                      ref={el => {
                                        if (el) el.indeterminate = groupSomeSelected;
                                      }}
                                      onChange={() => toggleDailyGroupFiles(groupSignable)}
                                      title={groupAllSelected ? `ยกเลิกทั้งกลุ่ม ${g.label}` : `เลือกทั้งกลุ่ม ${g.label} (${fmtNum(groupSignable.length)} ไฟล์)`}
                                      aria-label={`เลือกทั้งกลุ่ม ${g.label}`}
                                      className="accent-blue-900 w-4 h-4 shrink-0 cursor-pointer"
                                    />
                                  ) : (
                                    <span className="w-4 h-4 shrink-0" aria-hidden="true" />
                                  )
                                )}
                                <button
                                  type="button"
                                  onClick={() => toggleDocGroup(g.key)}
                                  className="flex-1 min-w-0 flex items-center gap-1.5 text-left"
                                >
                                  <span className="text-[10px] text-slate-400 shrink-0">{collapsed ? '▸' : '▾'}</span>
                                  {g.isFolder ? (
                                    <svg className="w-4 h-4 shrink-0 text-amber-500" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                                      <path d="M2.25 6.75A2.25 2.25 0 0 1 4.5 4.5h4.379a2.25 2.25 0 0 1 1.59.659l1.06 1.06a.75.75 0 0 0 .531.22H19.5a2.25 2.25 0 0 1 2.25 2.25v9A2.25 2.25 0 0 1 19.5 19.94h-15a2.25 2.25 0 0 1-2.25-2.25v-10.94Z" />
                                    </svg>
                                  ) : (
                                    <span className={`w-2 h-2 rounded-full shrink-0 ${g.dot}`} aria-hidden="true" />
                                  )}
                                  <span className="text-xs font-bold text-slate-800 truncate" title={g.label}>{g.label}</span>
                                </button>
                              </div>
                              <div className="flex items-center gap-1 shrink-0 text-[10px] font-bold tabular-nums">
                                {dailySelectMode && groupSelectedCount > 0 && (
                                  <span className="px-1.5 py-0.5 rounded bg-blue-900 text-white">
                                    {fmtNum(groupSelectedCount)}/{fmtNum(groupSignable.length)}
                                  </span>
                                )}
                                {g.isFolder && g.signedCount > 0 && (
                                  <span className="px-1 py-0.5 rounded bg-emerald-50 text-emerald-800">✓{g.signedCount}</span>
                                )}
                                {g.isFolder && g.rejectedCount > 0 && (
                                  <span className="px-1 py-0.5 rounded bg-rose-50 text-rose-700">×{g.rejectedCount}</span>
                                )}
                                <span className="px-1.5 py-0.5 rounded bg-white border border-slate-200/80 text-slate-700">
                                  {fmtNum(g.files.length)}
                                </span>
                              </div>
                            </div>
                            {!collapsed && (
                              <div className="divide-y divide-slate-100 border-t border-slate-100">
                                {g.files.map(renderDailyFileRow)}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
                </div>
              </div>
            </section>
            {msg && (
              <div className="fixed bottom-16 sm:bottom-5 left-1/2 -translate-x-1/2 z-30 px-3 w-full max-w-md flex justify-center pointer-events-none">
                <div role="status" className="pointer-events-auto text-xs font-medium text-white bg-blue-950/92 backdrop-blur-md border border-blue-950 rounded-full shadow-lg px-3.5 py-1.5 flex items-center gap-2.5">
                  <span>{msg}</span>
                  <button className="text-blue-200 hover:text-white font-semibold leading-none" onClick={() => setMsg('')} aria-label="ปิดแจ้งเตือน">×</button>
                </div>
              </div>
            )}
          </main>
        );
      })()}

      {tab === 'profile' && (() => {
        const savedDisplayName = user.sig_opts?.displayName || user.name || '';
        const savedFirstName = user.first_name || '';
        const savedLastName = user.last_name || '';
        const profileDirty =
          profileForm.displayName.trim() !== savedDisplayName.trim() ||
          profileForm.firstName.trim() !== savedFirstName.trim() ||
          profileForm.lastName.trim() !== savedLastName.trim();
        const isErrMsg = profileMsg.includes('ไม่') || profileMsg.includes('เต็ม');

        return (
          <main className="flex-1 min-h-0 w-full px-3 sm:px-5 py-2.5 sm:py-3 overflow-y-auto thin-scroll">
            <div className="w-full max-w-4xl mx-auto space-y-2.5 sm:space-y-3">
              {/* แถบข้อมูลบัญชี + ปุ่มออกจากระบบ (แถวเดียวกระชับ) */}
              <section className="rounded-2xl bg-blue-950 text-white shadow-md shadow-blue-950/10 px-3.5 py-2.5 sm:px-5 sm:py-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                  <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-white/15 border border-white/25 text-white text-base font-bold grid place-items-center shrink-0">
                    {(user.name || user.username || 'U').slice(0, 1).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-sm sm:text-base font-bold text-white truncate leading-tight">
                      {user.name}
                    </h2>
                    <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                      <span className="text-[11px] text-blue-100/85 truncate">@{user.username}</span>
                      <span className="inline-flex items-center rounded-full bg-white/15 border border-white/25 px-2 py-0 text-[10px] font-medium text-blue-50 leading-[16px]">
                        {ROLES[user.role]}
                      </span>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setLogoutConfirm(true)}
                  className="shrink-0 inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/20 bg-white/10 hover:bg-rose-500 hover:border-rose-500 active:scale-[0.98] text-white font-semibold px-3 h-8 sm:h-9 text-xs whitespace-nowrap transition-colors"
                >
                  <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 9V5.25A2.25 2.25 0 0 0 13.5 3h-6a2.25 2.25 0 0 0-2.25 2.25v13.5A2.25 2.25 0 0 0 7.5 21h6a2.25 2.25 0 0 0 2.25-2.25V15m3 0 3-3m0 0-3-3m3 3H9" />
                  </svg>
                  <span className="sm:hidden">ออก</span>
                  <span className="hidden sm:inline">ออกจากระบบ</span>
                </button>
              </section>

              {/* 2 การ์ดหลักกระชับ: ข้อมูลชื่อ + ลายเซ็นที่บันทึกไว้ */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 sm:gap-3 items-stretch">
                {/* ข้อมูลชื่อผู้ใช้ */}
                <form
                  onSubmit={saveProfile}
                  className="md:col-span-7 rounded-2xl bg-white border border-slate-200/80 shadow-sm p-3.5 sm:p-4 flex flex-col gap-2.5"
                >
                  <div className="flex items-center gap-2 pb-1.5 border-b border-slate-100">
                    <span className="w-6 h-6 rounded-lg bg-blue-50 text-blue-900 grid place-items-center shrink-0">
                      <UserIcon />
                    </span>
                    <h3 className="text-[13px] sm:text-sm font-bold text-slate-900 truncate">ข้อมูลชื่อผู้ใช้</h3>
                  </div>

                  <div className="grid grid-cols-2 gap-2 sm:gap-2.5 text-xs">
                    <label className="col-span-2 block space-y-1">
                      <span className="text-[11px] text-slate-600 font-medium">ชื่อที่แสดงในระบบ</span>
                      <input
                        className={fieldCls + ' h-9 px-3 text-xs'}
                        placeholder="เว้นว่างเพื่อใช้ชื่อ-นามสกุลด้านล่าง"
                        value={profileForm.displayName}
                        onChange={e => setProfileForm(f => ({ ...f, displayName: e.target.value }))}
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-[11px] text-slate-600 font-medium">ชื่อจริง</span>
                      <input
                        className={fieldCls + ' h-9 px-3 text-xs'}
                        placeholder="กรอกชื่อ"
                        value={profileForm.firstName}
                        onChange={e => setProfileForm(f => ({ ...f, firstName: e.target.value }))}
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-[11px] text-slate-600 font-medium">นามสกุล</span>
                      <input
                        className={fieldCls + ' h-9 px-3 text-xs'}
                        placeholder="กรอกนามสกุล"
                        value={profileForm.lastName}
                        onChange={e => setProfileForm(f => ({ ...f, lastName: e.target.value }))}
                      />
                    </label>
                  </div>

                  <div className="mt-auto flex items-center justify-between gap-2 pt-1 min-h-[32px]">
                    <p
                      role="status"
                      className={`text-[11px] font-medium truncate min-w-0 ${
                        profileMsg
                          ? isErrMsg
                            ? 'text-rose-600'
                            : 'text-emerald-700'
                          : 'text-amber-700'
                      }`}
                    >
                      {profileMsg || (profileDirty ? 'ยังไม่บันทึกการแก้ไข' : '')}
                    </p>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {profileDirty && (
                        <button
                          type="button"
                          onClick={() =>
                            setProfileForm({
                              displayName: savedDisplayName,
                              firstName: savedFirstName,
                              lastName: savedLastName
                            })
                          }
                          className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 font-medium px-2.5 h-8 text-xs whitespace-nowrap transition-colors"
                        >
                          ยกเลิก
                        </button>
                      )}
                      <button
                        type="submit"
                        disabled={profileSaving || !profileDirty}
                        className="inline-flex items-center justify-center rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.98] text-white font-semibold px-3.5 h-8 text-xs shadow-sm disabled:opacity-40 whitespace-nowrap transition-colors"
                      >
                        {profileSaving ? 'กำลังบันทึก…' : 'บันทึก'}
                      </button>
                    </div>
                  </div>
                </form>

                {/* ลายเซ็นที่บันทึกไว้ (แตะช่องว่างเพื่อเพิ่มได้โดยตรง ไม่ซ้ำปุ่ม) */}
                <section className="md:col-span-5 rounded-2xl bg-white border border-slate-200/80 shadow-sm p-3.5 sm:p-4 flex flex-col gap-2.5">
                  <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-slate-100">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-6 h-6 rounded-lg bg-amber-50 text-amber-700 grid place-items-center shrink-0">
                        <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" aria-hidden="true">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M16.862 4.487a2.1 2.1 0 1 1 2.97 2.97L7.5 19.79 3 21l1.21-4.5L16.862 4.487Z" />
                        </svg>
                      </span>
                      <h3 className="text-[13px] sm:text-sm font-bold text-slate-900 truncate">ลายเซ็น</h3>
                    </div>
                    <span className="text-[11px] font-semibold text-slate-500 tabular-nums shrink-0">
                      {savedSigs.length}/3
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 flex-1">
                    {[0, 1, 2].map(idx => {
                      const item = savedSigs[idx];
                      const isPrimary = idx === 0;
                      return item ? (
                        <div
                          key={idx}
                          className={`group relative min-h-[100px] sm:min-h-[120px] rounded-xl border p-1.5 flex flex-col items-center justify-between transition-colors ${
                            isPrimary
                              ? 'border-blue-300 bg-blue-50/40 ring-1 ring-inset ring-blue-100'
                              : 'border-slate-200 bg-slate-50/70'
                          }`}
                        >
                          <div className="w-full flex items-center justify-between gap-1 shrink-0">
                            <span
                              className={`text-[9px] font-bold px-1.5 rounded leading-[15px] ${
                                isPrimary
                                  ? 'bg-blue-900 text-white'
                                  : 'bg-white border border-slate-200 text-slate-500'
                              }`}
                            >
                              {isPrimary ? 'หลัก' : `#${idx + 1}`}
                            </span>
                            <button
                              type="button"
                              onClick={() => setDeleteProfileSigIdx(idx)}
                              aria-label={`ลบลายเซ็นที่ ${idx + 1}`}
                              className="w-5 h-5 rounded-full bg-white border border-rose-200 text-rose-600 hover:bg-rose-50 text-xs leading-none grid place-items-center shadow-sm"
                            >
                              ×
                            </button>
                          </div>

                          <div className="flex-1 min-h-0 w-full flex items-center justify-center py-0.5">
                            <img src={item} alt={`ลายเซ็น ${idx + 1}`} className="max-h-full max-w-full object-contain" />
                          </div>

                          {!isPrimary ? (
                            <button
                              type="button"
                              onClick={() => handleSetPrimaryProfileSig(idx)}
                              className="shrink-0 w-full rounded-md bg-white hover:bg-blue-50 border border-slate-200 hover:border-blue-200 text-[9px] font-semibold text-slate-600 hover:text-blue-900 h-5 leading-none transition-colors"
                            >
                              ตั้งเป็นหลัก
                            </button>
                          ) : (
                            <span className="shrink-0 text-[9px] font-medium text-blue-800/80 h-5 leading-5">
                              ค่าเริ่มต้น
                            </span>
                          )}
                        </div>
                      ) : (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => setProfilePadOpen(true)}
                          className="min-h-[100px] sm:min-h-[120px] rounded-xl border border-dashed border-slate-300 bg-slate-50/40 hover:bg-blue-50/50 hover:border-blue-300 flex flex-col items-center justify-center gap-0.5 text-slate-400 hover:text-blue-900 transition-colors"
                        >
                          <span className="text-lg leading-none font-light">+</span>
                          <span className="text-[10px] font-medium">เพิ่ม</span>
                        </button>
                      );
                    })}
                  </div>
                </section>
              </div>
            </div>

            {msg && (
              <div className="fixed bottom-16 sm:bottom-5 left-1/2 -translate-x-1/2 z-30 px-3 w-full max-w-md flex justify-center pointer-events-none">
                <div role="status" className="pointer-events-auto text-xs font-medium text-white bg-blue-950/92 backdrop-blur-md border border-blue-950 rounded-full shadow-lg px-3.5 py-1.5 flex items-center gap-2.5">
                  <span>{msg}</span>
                  <button className="text-blue-200 hover:text-white font-semibold leading-none" onClick={() => setMsg('')} aria-label="ปิดแจ้งเตือน">×</button>
                </div>
              </div>
            )}
          </main>
        );
      })()}

      {tab === 'docs' && (
      <main className="flex-1 min-h-0 w-full max-w-6xl mx-auto px-3 sm:px-5 py-2.5 sm:py-3 flex flex-col gap-2">
        {msg && (
          <div className="fixed bottom-16 sm:bottom-5 left-1/2 -translate-x-1/2 z-30 px-3 w-full max-w-md flex justify-center pointer-events-none">
            <div role="status" className="pointer-events-auto text-xs font-medium text-white bg-blue-950/92 backdrop-blur-md border border-blue-950 rounded-full shadow-lg px-3.5 py-1.5 flex items-center gap-2.5">
              <span>{msg}</span>
              <button className="text-blue-200 hover:text-white font-semibold leading-none" onClick={() => setMsg('')} aria-label="ปิดแจ้งเตือน">×</button>
            </div>
          </div>
        )}

        <section className="flex-1 min-h-0 rounded-2xl bg-white border border-slate-200/80 shadow-sm overflow-hidden flex flex-col relative">
          {/* ส่วนหัวรวม: ตำแหน่งโฟลเดอร์ + แผงตัวกรอง (เปิดจากแถบบน รูปแบบเดียวกับหน้ารายวัน) */}
          <div className="shrink-0 border-b border-slate-100 bg-slate-50/75">
            {/* แถวเดียวคงที่: ตำแหน่งโฟลเดอร์ + จำนวน */}
            <div className="px-2.5 sm:px-3 h-10 flex items-center justify-between gap-2 min-w-0">
              <div className="flex items-center gap-1.5 min-w-0 flex-1">
                {breadcrumbs.length > 1 && (
                  <button
                    type="button"
                    aria-label="ย้อนกลับหนึ่งชั้น"
                    title={`กลับไปที่ ${breadcrumbs[breadcrumbs.length - 2].name}`}
                    onClick={() => openFolder(breadcrumbs[breadcrumbs.length - 2].id)}
                    className="shrink-0 w-6 h-6 rounded-md border border-slate-200 bg-white hover:bg-blue-50 hover:border-blue-200 hover:text-blue-950 text-slate-600 grid place-items-center transition-colors"
                  >
                    <svg className="w-3.5 h-3.5" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                      <path fillRule="evenodd" d="M12.78 15.78a.75.75 0 0 1-1.06 0l-5.25-5.25a.75.75 0 0 1 0-1.06l5.25-5.25a.75.75 0 1 1 1.06 1.06L8.06 10l4.72 4.72a.75.75 0 0 1 0 1.06Z" clipRule="evenodd" />
                    </svg>
                  </button>
                )}
                <nav aria-label="ตำแหน่งโฟลเดอร์" className="flex items-center gap-0.5 min-w-0 overflow-x-auto thin-scroll text-[11px] sm:text-xs">
                  {breadcrumbs.length > 0 ? breadcrumbs.map((b, i) => {
                    const isLast = i === breadcrumbs.length - 1;
                    const isFirst = i === 0;
                    return (
                      <span key={b.id} className="flex items-center gap-0.5 shrink-0">
                        {i > 0 && <ChevronRight />}
                        <button
                          type="button"
                          title={b.name}
                          onClick={() => !isLast && openFolder(b.id)}
                          className={`inline-flex items-center gap-1 rounded px-1 h-5 whitespace-nowrap ${
                            isLast ? 'text-blue-950 font-semibold cursor-default' : 'text-slate-500 hover:text-slate-900'
                          }`}
                        >
                          {isFirst && (
                            <svg className="w-3 h-3 shrink-0 text-blue-900" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                              <path d="M2 5.5A2.5 2.5 0 0 1 4.5 3h3.379a2.5 2.5 0 0 1 1.768.732l.621.622a1 1 0 0 0 .707.292H15.5A2.5 2.5 0 0 1 18 7.146V14.5A2.5 2.5 0 0 1 15.5 17h-11A2.5 2.5 0 0 1 2 14.5v-9Z" />
                            </svg>
                          )}
                          <span className="max-w-[140px] sm:max-w-[240px] truncate">{b.name}</span>
                        </button>
                      </span>
                    );
                  }) : (
                    <span className="px-1 text-slate-400">PDF</span>
                  )}
                </nav>
                <span className="text-[11px] font-semibold text-slate-400 tabular-nums shrink-0">
                  · {fmtNum(visibleFolders.length + visibleFiles.length)}
                </span>
              </div>
            </div>

                {/* แผงตัวกรองทั้งหมด (รูปแบบเดียวกับหน้ารายวันทุกประการ) */}
                {filterOpen && (
                  <div className="px-2.5 sm:px-3 py-2 border-t border-slate-200/70 bg-white space-y-2">
                    {/* 1. แถบสถานะ 5 ปุ่ม */}
                    <div className="grid grid-cols-5 sm:inline-flex items-center p-0.5 rounded-xl bg-slate-100/90 border border-slate-200/70 gap-0.5 w-full sm:w-auto" role="radiogroup" aria-label="ตัวเลือกสถานะเอกสาร">
                      {STATUS_OPTIONS.map(opt => {
                        const active = statusFilter === opt.id;
                        const count = statusCounts && opt.id in statusCounts ? statusCounts[opt.id] : null;
                        const shortLabel =
                          opt.id === 'wait_head'
                            ? 'หัวหน้า'
                            : opt.id === 'wait_pcqi'
                              ? 'PCQI'
                              : opt.id === 'completed'
                                ? 'ครบ'
                                : opt.id === 'rejected'
                                  ? 'ไม่ผ่าน'
                                  : 'ทั้งหมด';
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            role="radio"
                            aria-checked={active}
                            title={count !== null ? `${opt.label} (${fmtNum(count)})` : opt.label}
                            onClick={() => changeStatus(opt.id)}
                            className={`inline-flex items-center justify-center gap-0.5 sm:gap-1 rounded-[9px] border px-1 sm:px-2.5 h-7 text-[10px] sm:text-[11px] font-medium tabular-nums whitespace-nowrap min-w-0 transition-colors ${
                              active
                                ? `${opt.active} shadow-sm`
                                : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-white/70'
                            }`}
                          >
                            <span className="sm:hidden truncate">{shortLabel}</span>
                            <span className="hidden sm:inline">{opt.label}</span>
                            {count !== null && (
                              <span className={`text-[9px] sm:text-[10px] font-bold tabular-nums shrink-0 ${
                                active ? 'text-white/90' : 'text-slate-400'
                              }`}>
                                {fmtNum(count)}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>

                    {/* 2. ค้นหา + เรียง + ปี + เดือน (เรียงแบบเดียวกับหน้ารายวัน) */}
                    <div className="flex flex-col sm:flex-row sm:items-center gap-1.5">
                      <div className="relative flex-1 min-w-0">
                        <span className="absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none">
                          <SearchIcon />
                        </span>
                        <input
                          className="w-full rounded-lg border border-slate-200 bg-slate-50/80 focus:bg-white pl-7 pr-6 h-8 text-[11px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-800/20 focus:border-blue-800"
                          placeholder="ค้นหาโฟลเดอร์หรือไฟล์ PDF…"
                          value={query}
                          onChange={e => setQuery(e.target.value)}
                        />
                        {query && (
                          <button
                            type="button"
                            aria-label="ล้างคำค้นหา"
                            className="absolute right-1 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 text-xs px-1"
                            onClick={() => setQuery('')}
                          >
                            ×
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-3 sm:flex items-center gap-1 shrink-0">
                        <select
                          aria-label="เรียงจาก"
                          className="min-w-0 sm:min-w-[88px] rounded-lg border border-slate-200 bg-slate-50/70 px-1.5 sm:px-2 h-8 text-[10px] sm:text-[11px] text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-800/20"
                          value={sortBy}
                          onChange={e => { setPageIdx(0); setSortBy(e.target.value); }}
                        >
                          <option value="name_asc">ชื่อ A–Z</option>
                          <option value="name_desc">ชื่อ Z–A</option>
                          <option value="date_desc">ล่าสุด</option>
                          <option value="date_asc">เก่าสุด</option>
                        </select>
                        <select
                          aria-label="กรองตามปี"
                          className="min-w-0 sm:min-w-[74px] rounded-lg border border-slate-200 bg-slate-50/70 px-1.5 sm:px-2 h-8 text-[10px] sm:text-[11px] text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-800/20"
                          value={filterYear}
                          onChange={e => { setPageIdx(0); setFilterYear(e.target.value); }}
                        >
                          <option value="">ทุกปี</option>
                          {availableYears.map(y => <option key={y} value={y}>{Number(y) + 543}</option>)}
                        </select>
                        <select
                          aria-label="กรองตามเดือน"
                          className="min-w-0 sm:min-w-[82px] rounded-lg border border-slate-200 bg-slate-50/70 px-1.5 sm:px-2 h-8 text-[10px] sm:text-[11px] text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-800/20"
                          value={filterMonth}
                          onChange={e => { setPageIdx(0); setFilterMonth(e.target.value); }}
                        >
                          <option value="">ทุกเดือน</option>
                          {MONTHS.map(([m, label]) => <option key={m} value={m}>{label}</option>)}
                        </select>
                      </div>
                    </div>
                  </div>
                )}
              </div>

          {/* แถบทางลัดโฟลเดอร์ที่ปักหมุด */}
          {pinnedItems.length > 0 && (
            <div className="shrink-0 flex items-center gap-1.5 overflow-x-auto thin-scroll px-2.5 sm:px-3 py-1.5 border-b border-slate-100 bg-amber-50/40">
              <span className="shrink-0 inline-flex items-center gap-1 text-[11px] font-semibold text-amber-800">
                <PinIcon filled />
                <span className="hidden sm:inline">ปักหมุด</span>
              </span>
              {pinnedItems.map(p => (
                <div
                  key={p.id}
                  className="shrink-0 inline-flex items-center rounded-lg border border-amber-200/90 bg-white hover:bg-amber-50 text-amber-950 overflow-hidden h-6 max-w-[180px] transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => openPinned(p)}
                    title={p.path ? `${p.path} / ${p.name}` : p.name}
                    className="px-2 h-full inline-flex items-center gap-1 text-[11px] font-medium min-w-0"
                  >
                    <span className="truncate">{p.name}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => togglePin(p)}
                    title="เลิกปักหมุดโฟลเดอร์"
                    aria-label={`เลิกปักหมุด ${p.name}`}
                    className="px-1.5 h-full border-l border-amber-200/70 text-amber-600 hover:bg-rose-50 hover:text-rose-600 text-xs leading-none"
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* แถบเลือกหลายไฟล์ (รูปแบบเดียวกับหน้ารายวัน: ความสูงคงที่ ปุ่มไม่ขยับ) */}
          {(selectMode || selectedBatch.length > 0) && (
            <div className="shrink-0 flex items-center gap-2 px-2.5 sm:px-3 h-10 border-b border-blue-100 bg-blue-50/55">
              {selectMode ? (
                <div className="flex-1 min-w-0 flex items-center gap-1 overflow-x-auto thin-scroll">
                  <span className="text-[11px] font-medium text-slate-500 shrink-0 mr-0.5">เลือก:</span>
                  {[5, 10, 20].map(n => (
                    <button
                      key={n}
                      type="button"
                      disabled={selectingAll || visibleFiles.length === 0}
                      onClick={() => selectFirstN(visibleFiles, n)}
                      className="w-7 h-7 rounded-lg border border-slate-200 bg-white hover:bg-blue-50 hover:border-blue-300 hover:text-blue-950 text-[11px] font-medium whitespace-nowrap tabular-nums disabled:opacity-40 transition-colors shrink-0"
                    >
                      {n}
                    </button>
                  ))}
                  <button
                    type="button"
                    disabled={selectingAll || visibleFiles.length === 0}
                    onClick={() => selectFirstN(visibleFiles, visibleFiles.length)}
                    className="shrink-0 rounded-lg border border-slate-200 bg-white hover:bg-blue-50 hover:border-blue-300 hover:text-blue-950 px-2 h-7 text-[11px] font-medium whitespace-nowrap tabular-nums disabled:opacity-40 transition-colors"
                  >
                    ทั้งหมด ({fmtNum(visibleFiles.length)})
                  </button>
                  <button
                    type="button"
                    disabled={selectingAll || selectedBatch.length >= MAX_BATCH}
                    onClick={selectAllAcrossPages}
                    className="shrink-0 inline-flex items-center justify-center gap-1 rounded-lg border border-blue-200 bg-white hover:bg-blue-100/70 text-blue-950 px-2 h-7 text-[11px] font-medium whitespace-nowrap tabular-nums disabled:opacity-40 transition-colors"
                    title={`ดึงไฟล์จากทุกหน้าในโฟลเดอร์นี้ตามตัวกรองปัจจุบัน (สูงสุด ${MAX_BATCH} ไฟล์)`}
                  >
                    {selectingAll && (
                      <span className="w-2.5 h-2.5 rounded-full border-[1.5px] border-blue-300 border-t-blue-900 animate-spin shrink-0" />
                    )}
                    <span>{selectingAll ? 'ดึง…' : `ทุกหน้า (${fmtNum(MAX_BATCH)})`}</span>
                  </button>
                  <button
                    type="button"
                    disabled={!selectedBatch.length || selectingAll}
                    onClick={() => setSelectedBatch([])}
                    className="shrink-0 rounded-lg border border-slate-200 bg-white hover:bg-rose-50 hover:border-rose-200 hover:text-rose-600 px-2 h-7 text-[11px] text-slate-500 disabled:opacity-35 whitespace-nowrap transition-colors"
                  >
                    ล้าง
                  </button>
                </div>
              ) : (
                <div className="flex-1 min-w-0 flex items-center gap-1.5">
                  <span className="text-[11px] font-medium text-blue-950 truncate tabular-nums">
                    เลือกไว้ {fmtNum(selectedBatch.length)}/{fmtNum(MAX_BATCH)} ไฟล์
                  </span>
                  <button
                    type="button"
                    disabled={selectingAll}
                    onClick={() => setSelectedBatch([])}
                    className="shrink-0 rounded-lg border border-slate-200 bg-white hover:bg-rose-50 hover:border-rose-200 hover:text-rose-600 px-2 h-7 text-[11px] text-slate-500 whitespace-nowrap transition-colors"
                  >
                    ล้าง
                  </button>
                </div>
              )}
              <button
                type="button"
                disabled={!selectedBatch.length || selectingAll}
                onClick={() => {
                  setSelectMode(false);
                  setDailySelectMode(false);
                  setTab('batch');
                }}
                className="shrink-0 w-[86px] sm:w-[116px] inline-flex items-center justify-center rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white h-7 text-[11px] font-semibold disabled:opacity-40 shadow-sm whitespace-nowrap tabular-nums transition-colors"
              >
                <span className="sm:hidden">เซ็น ({fmtNum(selectedBatch.length)})</span>
                <span className="hidden sm:inline">เซ็น ({fmtNum(selectedBatch.length)}/{fmtNum(MAX_BATCH)})</span>
              </button>
            </div>
          )}

          {loading && (
            <div className="h-0.5 w-full bg-blue-100 overflow-hidden shrink-0">
              <div className="h-full w-1/3 bg-blue-800 animate-pulse rounded-full" />
            </div>
          )}

          <div ref={listRef} className="flex-1 min-h-0 overflow-y-auto thin-scroll p-2 sm:p-2.5 space-y-2.5">
            {loading && !folders.length && !files.length && (
              <div className="space-y-2">
                <div className="flex items-center justify-center gap-2 py-1 text-xs font-medium text-blue-900">
                  <RefreshIcon spin />
                  <span>กำลังโหลดข้อมูลจาก Google Drive…</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-1.5">
                  {Array.from({ length: 4 }, (_, i) => (
                    <div key={i} className="h-9 rounded-xl border border-slate-100 bg-slate-50 animate-pulse" />
                  ))}
                </div>
                <div className="rounded-xl border border-slate-100 divide-y divide-slate-100 overflow-hidden">
                  {Array.from({ length: 5 }, (_, i) => (
                    <div key={i} className="flex items-center gap-2.5 px-2.5 py-1.5 animate-pulse">
                      <div className="w-6 h-6 rounded-lg bg-slate-200/80 shrink-0" />
                      <div className="h-3.5 rounded-md bg-slate-200/80 flex-1" style={{ maxWidth: `${48 + (i % 3) * 16}%` }} />
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* โฟลเดอร์ย่อย: การ์ดกริดกระชับ ลดการเลื่อนยาว */}
            {visibleFolders.length > 0 && (
              <div className="space-y-1">
                <div className="flex items-center justify-between px-0.5">
                  <span className="text-[11px] font-semibold text-slate-500 flex items-center gap-1.5">
                    <span>โฟลเดอร์</span>
                    <span className="px-1.5 py-0 rounded-full bg-slate-100 text-slate-600 text-[10px] font-bold tabular-nums leading-[15px]">
                      {fmtNum(visibleFolders.length)}
                    </span>
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-1.5">
                  {visibleFolders.map(f => {
                    const isPinned = pinnedItems.some(p => p.id === f.id);
                    return (
                      <div
                        key={f.id}
                        className={`group flex items-center rounded-xl border transition-all duration-150 overflow-hidden ${
                          pressedId === f.id
                            ? 'bg-blue-100/90 border-blue-300 scale-[0.99]'
                            : isPinned
                              ? 'bg-amber-50/40 border-amber-200/80 hover:border-amber-300'
                              : 'bg-slate-50/60 border-slate-200/80 hover:bg-blue-50/60 hover:border-blue-200'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => handleFolderClick(f.id)}
                          title={f.name}
                          className="flex-1 min-w-0 text-left px-2 py-1.5 flex items-center gap-1.5 active:scale-[0.99]"
                        >
                          <FolderIcon />
                          <span className="flex-1 text-xs sm:text-[13px] font-medium text-slate-800 truncate">{f.name}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => togglePin(f)}
                          title={isPinned ? 'เลิกปักหมุดโฟลเดอร์นี้' : 'ปักหมุดโฟลเดอร์ที่ใช้บ่อย'}
                          aria-label={isPinned ? `เลิกปักหมุด ${f.name}` : `ปักหมุด ${f.name}`}
                          className={`w-6 h-6 mr-0.5 rounded-md grid place-items-center shrink-0 transition-colors ${
                            isPinned
                              ? 'text-amber-600 hover:bg-amber-100'
                              : 'text-slate-300 hover:text-amber-600 hover:bg-amber-50'
                          }`}
                        >
                          <PinIcon filled={isPinned} />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* รายการไฟล์ PDF: แถวแน่น เรียบร้อย สถานะเรียงขวาในคอม */}
            {visibleFiles.length > 0 && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between px-0.5">
                  <span className="text-[11px] font-semibold text-slate-500 flex items-center gap-1.5">
                    <span>ไฟล์ PDF</span>
                    <span className="px-1.5 py-0 rounded-full bg-slate-100 text-slate-600 text-[10px] font-bold tabular-nums leading-[16px]">
                      {fmtNum(visibleFiles.length)}
                    </span>
                  </span>
                  {selectMode && (
                    <span className="text-[11px] text-blue-800 font-medium">แตะรายการเพื่อเลือก</span>
                  )}
                </div>
                <div className="rounded-xl border border-slate-200/80 divide-y divide-slate-100 bg-white overflow-hidden">
                  {visibleFiles.map(f => {
                    const uniqueRoles = [...new Set(f.roles)];
                    const checked = selectedBatch.some(x => x.id === f.id);
                    const badges = (statusFilter === 'rejected' || f.status === 'rejected') ? (
                      <>
                        <span className="inline-flex items-center rounded-md bg-rose-50 border border-rose-200/80 px-1.5 py-0.5 text-[10px] font-medium text-rose-700 whitespace-nowrap">
                          ไม่อนุมัติ{f.rejection?.name ? ` (${f.rejection.name}${f.rejection.role ? ` · ${ROLES[f.rejection.role] || f.rejection.role}` : ''})` : ''}
                        </span>
                        {f.rejection?.reason && (
                          <span className="inline-flex items-center rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600 truncate max-w-[180px]" title={f.rejection.reason}>
                            {f.rejection.reason}
                          </span>
                        )}
                      </>
                    ) : (statusFilter === 'completed' || f.status === 'completed') ? (
                      <span className="inline-flex items-center rounded-md bg-emerald-50 border border-emerald-200/80 px-1.5 py-0.5 text-[10px] font-medium text-emerald-800 whitespace-nowrap">
                        อนุมัติครบ
                      </span>
                    ) : (
                      <>
                        {(uniqueRoles as string[]).map(r => (
                          <span key={r} className="inline-flex items-center rounded-md bg-blue-50 border border-blue-200/70 px-1.5 py-0.5 text-[10px] font-medium text-blue-950 whitespace-nowrap">
                            {ROLES[r]}เซ็นแล้ว
                          </span>
                        ))}
                        {!uniqueRoles.includes('HEAD') && (
                          <span className="inline-flex items-center rounded-md bg-amber-50 border border-amber-200/70 px-1.5 py-0.5 text-[10px] font-medium text-amber-800 whitespace-nowrap">
                            รอหัวหน้า
                          </span>
                        )}
                        {!uniqueRoles.includes('PCQI') && (
                          <span className="inline-flex items-center rounded-md bg-sky-50 border border-sky-200/70 px-1.5 py-0.5 text-[10px] font-medium text-sky-800 whitespace-nowrap">
                            รอ PCQI
                          </span>
                        )}
                      </>
                    );

                    return (
                      <button
                        key={f.id}
                        type="button"
                        className={`w-full text-left px-2.5 sm:px-3 py-1.5 flex items-center gap-2 transition-all duration-150 ${
                          checked
                            ? 'bg-blue-50/90 ring-1 ring-inset ring-blue-300'
                            : pressedId === f.id
                              ? 'bg-blue-100/80'
                              : 'hover:bg-blue-50/60 active:bg-blue-100/60'
                        }`}
                        onClick={() => (selectMode ? toggleBatchFile(f) : handleFileClick(f))}
                      >
                        {selectMode && (
                          <input
                            type="checkbox"
                            readOnly
                            checked={checked}
                            className="accent-blue-900 w-4 h-4 shrink-0 pointer-events-none"
                          />
                        )}
                        <span className="inline-flex items-center justify-center w-6 h-6 sm:w-7 sm:h-7 rounded-lg bg-rose-50 text-rose-600 border border-rose-100 text-[9px] font-bold tracking-tight shrink-0">
                          PDF
                        </span>
                        <div className="flex-1 min-w-0 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-0.5 sm:gap-3">
                          <span className="text-[13px] sm:text-sm font-medium text-slate-800 truncate min-w-0" title={f.name}>
                            {f.name}
                          </span>
                          <div className="flex flex-wrap sm:flex-nowrap items-center gap-1 shrink-0">
                            {!selectMode && checked && (
                              <span className="inline-flex items-center rounded-md bg-blue-900 px-1.5 py-0.5 text-[10px] font-semibold text-white whitespace-nowrap">
                                เลือกแล้ว
                              </span>
                            )}
                            {badges}
                          </div>
                        </div>
                        {!selectMode && <ChevronRight />}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {!loading && !visibleFolders.length && !visibleFiles.length && (
              <div className="py-10 px-4 flex flex-col items-center justify-center gap-2 text-center">
                <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-400 grid place-items-center">
                  <FolderIcon />
                </div>
                <p className="text-sm font-medium text-slate-600">ไม่มีโฟลเดอร์หรือเอกสารในหน้านี้</p>
              </div>
            )}
          </div>

          {pages.length > 0 && (
            <div className="shrink-0 px-2.5 sm:px-3 py-1.5 bg-slate-50/90 border-t border-slate-200/80 flex items-center justify-between gap-2 text-xs text-slate-600">
              <div className="flex items-center gap-1 overflow-x-auto thin-scroll">
                <button
                  type="button"
                  className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 font-medium h-7 px-2 text-xs shrink-0 whitespace-nowrap disabled:opacity-40 transition-colors"
                  disabled={pageIdx === 0 || loadingMore}
                  onClick={() => { setPageIdx(i => Math.max(0, i - 1)); scrollTop(); }}
                >
                  <span>‹</span>
                  <span className="hidden sm:inline ml-1">ก่อนหน้า</span>
                </button>
                {pageRanges.map((label, i) => (
                  <button
                    key={i}
                    type="button"
                    className={`rounded-lg px-2 h-7 text-[11px] font-medium border shrink-0 whitespace-nowrap tabular-nums transition-colors ${
                      i === pageIdx
                        ? 'bg-blue-900 text-white border-blue-900 shadow-sm'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                    onClick={() => { setPageIdx(i); scrollTop(); }}
                  >
                    {label}
                  </button>
                ))}
                <button
                  type="button"
                  className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 font-medium h-7 px-2 text-xs shrink-0 whitespace-nowrap disabled:opacity-40 transition-colors"
                  disabled={!hasNext || loadingMore}
                  onClick={() => { goNextPage(); scrollTop(); }}
                >
                  <span>{loadingMore ? 'โหลด…' : 'ถัดไป'}</span>
                  {!loadingMore && <span className="ml-1">›</span>}
                </button>
              </div>
              <span className="text-[11px] text-slate-500 shrink-0 whitespace-nowrap tabular-nums">
                หน้า {pageIdx + 1} · {fmtNum(visibleFolders.length + visibleFiles.length)} รายการ
              </span>
            </div>
          )}
        </section>
      </main>
      )}

      {/* แถบเมนูด้านล่างสำหรับมือถือ */}
      <nav aria-label="เมนูมือถือ" className="sm:hidden shrink-0 z-20 bg-white/95 backdrop-blur-md border-t border-slate-200/80 grid grid-cols-5 h-14">
        {navItems.map(item => (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              setTab(item.id);
              if (item.id === 'home') loadDashboard(true);
              if (item.id === 'daily') loadDaily(dailyDate);
            }}
            className={`relative flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors ${
              tab === item.id ? 'text-blue-900' : 'text-slate-500'
            }`}
          >
            {item.icon}
            <span className="truncate max-w-full px-0.5">{item.label}</span>
            {item.badge > 0 && (
              <span className={`absolute top-1 right-2.5 min-w-[16px] h-4 px-1 rounded-full text-white text-[9px] font-bold grid place-items-center tabular-nums ${
                item.badgeTone === 'amber' ? 'bg-amber-600' : 'bg-emerald-600'
              }`}>
                {fmtNum(item.badge)}
              </span>
            )}
          </button>
        ))}
      </nav>
      </div>


      {profilePadOpen && (
        <SignatureModal
          onSave={handleAddProfileSig}
          onClose={() => setProfilePadOpen(false)}
        />
      )}

      {deleteProfileSigIdx !== null && (
        <div className="fixed inset-0 z-40 bg-slate-900/50 backdrop-blur-sm grid place-items-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl p-5 space-y-3 w-full max-w-sm">
            <h2 className="font-bold text-base text-rose-700">ยืนยันลบลายเซ็นที่บันทึกไว้</h2>
            {savedSigs[deleteProfileSigIdx] && (
              <div className="border border-slate-200 rounded-xl p-2 bg-slate-50 flex justify-center h-20 items-center">
                <img src={savedSigs[deleteProfileSigIdx]} alt="ลายเซ็นที่จะลบ" className="max-h-16 object-contain" />
              </div>
            )}
            <p className="text-xs text-slate-600">ต้องการลบลายเซ็นที่ {deleteProfileSigIdx + 1} ออกจากบัญชีของคุณใช่หรือไม่?</p>
            <div className="flex gap-2 justify-end pt-1">
              <button className={ghostBtn} onClick={() => setDeleteProfileSigIdx(null)}>ยกเลิก</button>
              <button className={dangerBtn} onClick={() => handleDeleteProfileSig(deleteProfileSigIdx)}>ยืนยันลบ</button>
            </div>
          </div>
        </div>
      )}

      {logoutConfirm && (
        <div className="fixed inset-0 z-30 bg-slate-900/40 backdrop-blur-sm grid place-items-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl p-5 space-y-3 w-full max-w-sm">
            <h2 className="font-bold text-base text-slate-900">ยืนยันออกจากระบบ</h2>
            <p className="text-sm text-slate-600">ต้องการออกจากระบบใช่หรือไม่?</p>
            <div className="flex gap-2 justify-end pt-1">
              <button className={ghostBtn} onClick={() => setLogoutConfirm(false)}>ยกเลิก</button>
              <button className={dangerBtn} onClick={logout}>ยืนยันออก</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
