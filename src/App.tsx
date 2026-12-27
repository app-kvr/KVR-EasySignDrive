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
const MONTH_FULL = {
  '01': 'มกราคม', '02': 'กุมภาพันธ์', '03': 'มีนาคม', '04': 'เมษายน',
  '05': 'พฤษภาคม', '06': 'มิถุนายน', '07': 'กรกฎาคม', '08': 'สิงหาคม',
  '09': 'กันยายน', '10': 'ตุลาคม', '11': 'พฤศจิกายน', '12': 'ธันวาคม'
};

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
const primaryBtn = 'inline-flex items-center justify-center gap-1.5 rounded-xl bg-teal-700 hover:bg-teal-800 active:scale-[0.99] text-white font-medium px-4 h-10 text-sm shadow-sm disabled:opacity-50';
const ghostBtn = 'inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-medium px-3 h-10 text-sm disabled:opacity-50';
const dangerBtn = 'inline-flex items-center justify-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-medium px-4 h-10 text-sm shadow-sm disabled:opacity-50';
const fieldCls = 'w-full rounded-xl border border-slate-200 bg-white px-3.5 h-10 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-600/25 focus:border-teal-600';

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
function loadLocalPins() {
  try {
    const raw = localStorage.getItem(PINS_KEY);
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
  const [dailyData, setDailyData] = useState({ dates: [], selectedDate: '', items: [] });
  const [dailyDate, setDailyDate] = useState('');
  const [dailyLoading, setDailyLoading] = useState(false);
  const [dailyYear, setDailyYear] = useState('');
  const [dailyMonth, setDailyMonth] = useState('');
  const [dailyGroupBy, setDailyGroupBy] = useState('folder'); // 'folder' | 'status' | 'none'
  const [dailyCollapsedGroups, setDailyCollapsedGroups] = useState({});
  const [dailyCollapsedPeriods, setDailyCollapsedPeriods] = useState({});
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
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'wait_head' | 'wait_pcqi' | 'completed' | 'rejected'
  const [query, setQuery] = useState('');
  const [filterYear, setFilterYear] = useState('');
  const [filterMonth, setFilterMonth] = useState('');
  const [sortBy, setSortBy] = useState('name_asc');
  const [filterOpen, setFilterOpen] = useState(false);
  const [msg, setMsg] = useState('');
  const [logoutConfirm, setLogoutConfirm] = useState(false);
  const [profileForm, setProfileForm] = useState({ firstName: '', lastName: '' });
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
    if (u) setUser(JSON.parse(u));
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
      firstName: user.first_name || '',
      lastName: user.last_name || ''
    });
  }, [user?.username, user?.first_name, user?.last_name]);

  const defaultStatus = user?.role === 'HEAD' ? 'wait_head' : user?.role === 'PCQI' ? 'wait_pcqi' : 'all';
  useEffect(() => {
    if (!user?.role) return;
    setStatusFilter(user.role === 'HEAD' ? 'wait_head' : 'wait_pcqi');
  }, [user?.username, user?.role]);

  useEffect(() => {
    if (!user) return;
    const fromDb = user?.sig_opts?.pinnedItems;
    if (Array.isArray(fromDb)) {
      const onlyFolders = fromDb.filter(it => it && it.id && it.name && it.type !== 'file').slice(0, 30);
      setPinnedItems(onlyFolders);
      try { localStorage.setItem(PINS_KEY, JSON.stringify(onlyFolders)); } catch {}
    } else {
      setPinnedItems(loadLocalPins());
    }
  }, [user?.username]);

  const persistPins = nextPins => {
    const cleaned = nextPins.slice(0, 30);
    setPinnedItems(cleaned);
    try { localStorage.setItem(PINS_KEY, JSON.stringify(cleaned)); } catch {}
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
          'content-type': 'application/json'
        },
        body: JSON.stringify({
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
        last_name: d.last_name
      });
      setProfileMsg('บันทึกข้อมูลโปรไฟล์แล้ว');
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
        localStorage.setItem('sigList', serialized);
        localStorage.setItem('sig', cleaned[0]);
        sessionStorage.setItem('sig', cleaned[0]);
      } else {
        localStorage.removeItem('sigList');
        localStorage.removeItem('sig');
        sessionStorage.removeItem('sig');
      }
    } catch {}
    updateUser({ sig_image: serialized });
    try {
      const r = await fetch('/api/user/profile', {
        method: 'PATCH',
        headers: {
          'x-username': user.username,
          'x-passcode': user.password,
          'content-type': 'application/json'
        },
        body: JSON.stringify({ sigImage: serialized })
      });
      if (r.status === 401) { logout(); return setMsg('ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง'); }
      if (!r.ok) {
        const d = await r.json().catch(() => ({}));
        setProfileMsg(d.error || 'บันทึกลายเซ็นไม่สำเร็จ');
        return;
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
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-teal-600 to-teal-800 text-white grid place-items-center shadow-md shadow-teal-900/20">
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

  const navItems = [
    { id: 'home', label: 'หน้าแรก', icon: <HomeIcon /> },
    { id: 'batch', label: 'เซ็นเอกสาร', icon: <BatchIcon />, badge: selectedBatch.length || 0, badgeTone: 'teal' },
    { id: 'docs', label: 'เอกสาร', icon: <DocsIcon />, badge: myPendingCount || 0, badgeTone: 'amber' },
    { id: 'daily', label: 'รายวัน', icon: <CalendarIcon /> },
    { id: 'profile', label: 'โปรไฟล์', icon: <UserIcon /> }
  ];

  return (
    <div className="h-dvh flex flex-col sm:flex-row overflow-hidden">
      {/* เมนูข้างซ้ายสำหรับคอม (ย่อ/ขยายได้) */}
      <aside className={`hidden sm:flex sm:flex-col shrink-0 bg-white/95 backdrop-blur-md border-r border-slate-200/80 justify-between transition-[width] duration-200 ${
        sidebarCollapsed ? 'w-16 p-2' : 'w-56 p-3'
      }`}>
        <div className="space-y-4">
          <div className={`flex items-center pt-1 ${sidebarCollapsed ? 'flex-col gap-2' : 'justify-between gap-2 px-1.5'}`}>
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-teal-600 to-teal-800 text-white grid place-items-center shrink-0 shadow-sm">
                <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M16.862 4.487a2.1 2.1 0 1 1 2.97 2.97L7.5 19.79 3 21l1.21-4.5L16.862 4.487Z" />
                </svg>
              </div>
              {!sidebarCollapsed && (
                <div className="min-w-0">
                  <h1 className="text-sm font-bold text-slate-900 leading-tight truncate">EasySign Drive</h1>
                  <p className="text-[11px] text-slate-500 truncate">ระบบเซ็นเอกสาร PDF</p>
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={toggleSidebar}
              title={sidebarCollapsed ? 'ขยายเมนู' : 'ย่อเมนู'}
              aria-label={sidebarCollapsed ? 'ขยายเมนู' : 'ย่อเมนู'}
              className="w-7 h-7 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-500 hover:text-slate-800 grid place-items-center shrink-0 transition-colors"
            >
              <svg className={`w-3.5 h-3.5 transition-transform duration-200 ${sidebarCollapsed ? 'rotate-180' : ''}`} viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                <path fillRule="evenodd" d="M12.78 15.78a.75.75 0 0 1-1.06 0l-5.25-5.25a.75.75 0 0 1 0-1.06l5.25-5.25a.75.75 0 1 1 1.06 1.06L8.06 10l4.72 4.72a.75.75 0 0 1 0 1.06Z" clipRule="evenodd" />
              </svg>
            </button>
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
                className={`relative w-full flex items-center rounded-xl h-10 text-sm font-medium transition-all ${
                  sidebarCollapsed ? 'justify-center px-0' : 'gap-2.5 px-3'
                } ${
                  tab === item.id
                    ? 'bg-teal-700 text-white shadow-sm'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                {item.icon}
                {!sidebarCollapsed && <span className="flex-1 text-left truncate">{item.label}</span>}
                {item.badge > 0 && (
                  sidebarCollapsed ? (
                    <span className={`absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full text-white text-[9px] font-bold grid place-items-center tabular-nums shadow-sm ${
                      item.badgeTone === 'amber' ? 'bg-amber-600' : 'bg-teal-700'
                    }`}>
                      {item.badgeTone === 'amber' ? fmtNum(item.badge) : item.badge}
                    </span>
                  ) : (
                    <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold tabular-nums ${
                      tab === item.id
                        ? 'bg-white/25 text-white'
                        : item.badgeTone === 'amber'
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-teal-100 text-teal-800'
                    }`}>
                      {item.badgeTone === 'amber' ? fmtNum(item.badge) : item.badge}
                    </span>
                  )
                )}
              </button>
            ))}
          </nav>
        </div>

        <div className="border-t border-slate-100 pt-3 space-y-2">
          {!sidebarCollapsed && (
            <div className="px-2">
              <p className="text-xs font-semibold text-slate-800 truncate">{user.name}</p>
              <p className="text-[11px] text-teal-700 font-medium">{ROLES[user.role]}</p>
            </div>
          )}
          <button
            type="button"
            title="ออกจากระบบ"
            aria-label="ออกจากระบบ"
            onClick={() => setLogoutConfirm(true)}
            className={`w-full flex items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50/70 hover:bg-rose-100 text-rose-700 font-medium h-9 text-xs ${
              sidebarCollapsed ? 'px-0' : 'px-3'
            }`}
          >
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 9V5.25A2.25 2.25 0 0 0 13.5 3h-6a2.25 2.25 0 0 0-2.25 2.25v13.5A2.25 2.25 0 0 0 7.5 21h6a2.25 2.25 0 0 0 2.25-2.25V15m3 0 3-3m0 0-3-3m3 3H9" />
            </svg>
            {!sidebarCollapsed && <span>ออกจากระบบ</span>}
          </button>
        </div>
      </aside>

      <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
      {tab !== 'batch' && (
      <header className="shrink-0 z-20 bg-white/85 backdrop-blur-md border-b border-slate-200/80">
        <div className="w-full px-3 sm:px-6 h-12 sm:h-14 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="sm:hidden w-8 h-8 rounded-xl bg-gradient-to-br from-teal-600 to-teal-800 text-white grid place-items-center shrink-0 shadow-sm">
              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                <path strokeLinecap="round" strokeLinejoin="round" d="M16.862 4.487a2.1 2.1 0 1 1 2.97 2.97L7.5 19.79 3 21l1.21-4.5L16.862 4.487Z" />
              </svg>
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-slate-900 leading-tight truncate">
                {tab === 'home' ? 'หน้าแรก' : tab === 'docs' ? 'เอกสาร' : tab === 'daily' ? 'บันทึกเอกสารรายวัน' : 'โปรไฟล์'}
              </h2>
              <p className="sm:hidden text-[11px] text-slate-500 truncate">
                {user.name} · <span className="text-teal-700 font-medium">{ROLES[user.role]}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              className={ghostBtn + ' px-2.5 h-9'}
              onClick={() => (tab === 'docs' ? load(folderId) : tab === 'daily' ? loadDaily(dailyDate, true) : loadDashboard())}
              disabled={tab === 'docs' ? loading : tab === 'daily' ? dailyLoading : dashLoading}
              title="รีเฟรช"
            >
              <RefreshIcon spin={tab === 'docs' ? loading : tab === 'daily' ? dailyLoading : dashLoading} />
              <span className="hidden sm:inline">รีเฟรช</span>
            </button>
          </div>
        </div>
      </header>
      )}

      {tab === 'home' && (
        <main className="flex-1 min-h-0 w-full px-3 sm:px-6 py-3 sm:py-4 overflow-y-auto thin-scroll space-y-3">
          {/* การ์ดต้อนรับ */}
          <section className="rounded-2xl bg-gradient-to-br from-teal-700 to-teal-900 text-white px-4 py-3.5 sm:px-5 sm:py-4 shadow-sm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-center gap-2.5 flex-wrap min-w-0">
              <h2 className="text-base sm:text-lg font-bold leading-tight truncate">{user.name}</h2>
              <span className="inline-flex items-center rounded-full bg-white/15 border border-white/25 px-2 py-0.5 text-[10px] font-medium text-teal-50">
                {ROLES[user.role]}
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setTab('batch')}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-white text-teal-900 hover:bg-teal-50 font-semibold px-3.5 h-9 text-xs shadow-sm shrink-0 transition-colors"
              >
                <BatchIcon />
                <span>เซ็นเอกสาร</span>
              </button>
              <button
                type="button"
                onClick={() => { changeStatus(defaultStatus); setTab('docs'); }}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-white/12 hover:bg-white/20 border border-white/25 text-white font-medium px-3.5 h-9 text-xs shrink-0 transition-colors"
              >
                <DocsIcon />
                <span>ดูเอกสาร</span>
              </button>
            </div>
          </section>

          {/* แผนผังเส้นทางเอกสาร + จำนวนสรุปในที่เดียว (ไม่ซ้ำซ้อน) */}
          <section className="rounded-2xl bg-white border border-slate-200/80 shadow-sm p-3.5 sm:p-4">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2">
                <FolderIcon />
                <h3 className="text-sm font-bold text-slate-900">เส้นทางเอกสาร (Google Drive)</h3>
              </div>
              <span className="text-[10px] font-medium text-slate-400 hidden sm:inline">
                กดแต่ละขั้นเพื่อเปิดดูไฟล์ได้ทันที
              </span>
            </div>

            <div className="flex flex-col md:flex-row md:items-stretch gap-2">
              {/* Step 1: Root / PDF */}
              <button
                type="button"
                onClick={() => { changeStatus('all'); setTab('docs'); }}
                className="flex-1 text-left rounded-xl border border-slate-200 bg-slate-50/80 hover:bg-slate-100 hover:border-slate-300 px-3.5 py-3 transition-colors flex flex-col justify-between"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-semibold text-slate-500">1. โฟลเดอร์รอเซ็น</span>
                  <span className="text-sm font-bold text-slate-800 bg-white border border-slate-200 rounded-md px-2 py-0.5 tabular-nums">
                    {dashLoading && !dash ? '…' : fmtNum((dash?.unsignedCount ?? 0) + (dash?.partialPending ?? 0))}
                  </span>
                </div>
                <p className="text-xs font-bold text-slate-800 mt-1.5 truncate">KVR-258963178 / PDF / …</p>
                <p className="text-[10px] text-slate-500 mt-0.5 tabular-nums">
                  ไฟล์ใหม่ {fmtNum(dash?.unsignedCount)} · รอต่อ {fmtNum(dash?.partialPending)}
                </p>
              </button>

              <span className="hidden md:grid place-items-center text-slate-300 shrink-0">
                <ChevronRight />
              </span>

              {/* Step 2: Signing (HEAD + PCQI) */}
              <div className="flex-1 rounded-xl border border-teal-200/80 bg-teal-50/40 px-3.5 py-3 flex flex-col justify-between">
                <span className="text-[10px] font-semibold text-teal-800">2. รอลงนาม (ครบ 2 บทบาท)</span>
                <div className="grid grid-cols-2 gap-1.5 mt-2">
                  <button
                    type="button"
                    onClick={() => { changeStatus('wait_head'); setTab('docs'); }}
                    className="text-left rounded-lg bg-white border border-amber-200 hover:bg-amber-50 px-2.5 py-1.5 transition-colors"
                  >
                    <p className="text-[10px] font-medium text-amber-700">รอหัวหน้า</p>
                    <p className="text-lg font-bold text-amber-900 tabular-nums leading-tight">
                      {dashLoading && !dash ? '…' : fmtNum(dash?.waitingHead)}
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => { changeStatus('wait_pcqi'); setTab('docs'); }}
                    className="text-left rounded-lg bg-white border border-sky-200 hover:bg-sky-50 px-2.5 py-1.5 transition-colors"
                  >
                    <p className="text-[10px] font-medium text-sky-700">รอ PCQI</p>
                    <p className="text-lg font-bold text-sky-900 tabular-nums leading-tight">
                      {dashLoading && !dash ? '…' : fmtNum(dash?.waitingPcqi)}
                    </p>
                  </button>
                </div>
              </div>

              <span className="hidden md:grid place-items-center text-slate-300 shrink-0">
                <ChevronRight />
              </span>

              {/* Step 3: Output folders */}
              <div className="flex-1 grid grid-cols-2 md:grid-cols-1 gap-1.5">
                <button
                  type="button"
                  onClick={() => { changeStatus('completed'); setTab('docs'); }}
                  className="text-left rounded-xl border border-emerald-200/80 bg-emerald-50/60 hover:bg-emerald-50 px-3 py-2 flex items-center justify-between gap-2 transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold text-emerald-900 truncate">3. PDF / เซ็นแล้ว / …</p>
                    <p className="text-[10px] text-emerald-700/80 truncate">อนุมัติครบอัตโนมัติ</p>
                  </div>
                  <span className="text-sm font-bold text-emerald-800 bg-white border border-emerald-200 rounded-md px-2 py-0.5 tabular-nums shrink-0">
                    {dashLoading && !dash ? '…' : fmtNum(dash?.completed)}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => { changeStatus('rejected'); setTab('docs'); }}
                  className="text-left rounded-xl border border-rose-200/80 bg-rose-50/60 hover:bg-rose-50 px-3 py-2 flex items-center justify-between gap-2 transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold text-rose-900 truncate">PDF / ไม่อนุมัติ / …</p>
                    <p className="text-[10px] text-rose-700/80 truncate">ย้ายเมื่อไม่อนุมัติ</p>
                  </div>
                  <span className="text-sm font-bold text-rose-800 bg-white border border-rose-200 rounded-md px-2 py-0.5 tabular-nums shrink-0">
                    {dashLoading && !dash ? '…' : fmtNum(dash?.rejectedCount)}
                  </span>
                </button>
              </div>
            </div>
            <p className="mt-3 pt-2.5 border-t border-slate-100 text-[11px] text-slate-500 leading-relaxed">
              <strong className="text-slate-700">เงื่อนไขการย้ายไฟล์:</strong>{' '}
              เซ็นครบ 1 บทบาท ไฟล์จะยังอยู่ที่ <span className="font-medium text-slate-700">PDF/…</span> เดิมเพื่อรอเซ็นให้ครบ ·
              เมื่อครบทั้ง <span className="font-medium text-amber-800">หัวหน้า</span> + <span className="font-medium text-sky-800">PCQI</span> ระบบจะย้ายไป <span className="font-medium text-emerald-800">PDF/เซ็นแล้ว/…</span> อัตโนมัติ (แยกตามโฟลเดอร์ปี/แผนก/ฟอร์มเดิม) ·
              หากกด <span className="font-medium text-rose-700">ไม่อนุมัติ</span> จะย้ายไป <span className="font-medium text-rose-700">PDF/ไม่อนุมัติ/…</span> ทันที
            </p>
          </section>

          {/* โฟลเดอร์ที่ปักหมุดที่ใช้บ่อย */}
          {pinnedItems.length > 0 && (
            <section className="rounded-2xl bg-white border border-amber-200/80 shadow-sm p-3.5 sm:p-4">
              <div className="flex items-center justify-between gap-2 mb-2.5">
                <div className="flex items-center gap-1.5 text-amber-800">
                  <PinIcon filled />
                  <h3 className="text-sm font-bold text-slate-900">โฟลเดอร์ที่ปักหมุด</h3>
                </div>
                <span className="rounded-md bg-amber-50 text-amber-800 border border-amber-200/70 px-2 py-0.5 text-[11px] font-medium tabular-nums">
                  {pinnedItems.length} โฟลเดอร์
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {pinnedItems.map(p => (
                  <div
                    key={p.id}
                    className="group flex items-center gap-2 rounded-xl border border-slate-200/90 bg-slate-50/70 hover:bg-amber-50/60 hover:border-amber-300/80 pl-2.5 pr-1.5 py-2 transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => openPinned(p)}
                      className="flex-1 min-w-0 flex items-center gap-2 text-left"
                      title={p.path ? `${p.path} / ${p.name}` : p.name}
                    >
                      <FolderIcon />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-slate-800 truncate">{p.name}</p>
                        <p className="text-[10px] text-slate-400 truncate">
                          {p.path || 'โฟลเดอร์'}
                        </p>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => togglePin(p)}
                      title="เลิกปักหมุดโฟลเดอร์"
                      aria-label={`เลิกปักหมุด ${p.name}`}
                      className="w-7 h-7 rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 grid place-items-center shrink-0 text-sm leading-none"
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* แบ่ง 2 คอลัมน์บนจอใหญ่: รายการรอเซ็นต่อ + ประวัติการเซ็นล่าสุด */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 items-start">
          {/* รายการเอกสารที่รอการเซ็นต่อ (กดเปิดเซ็นได้ทันที) */}
          <section className="rounded-2xl bg-white border border-slate-200/80 shadow-sm overflow-hidden">
            <div className="px-4 py-2.5 border-b border-slate-100 flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900">รายการที่รอเซ็นต่อ</h3>
              <span className="rounded-md bg-slate-100 text-slate-600 px-2 py-0.5 text-[11px] font-medium tabular-nums">
                {fmtNum(dash?.partialPending)} ไฟล์
              </span>
            </div>
            <div className="divide-y divide-slate-100">
              {dash?.pendingFiles?.length ? dash.pendingFiles.map(f => {
                const isMine = f.waitingFor === user.role;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => handleFileClick(f)}
                    className={`w-full text-left px-4 py-2.5 flex items-center gap-3 transition-all duration-150 ${
                      pressedId === f.id
                        ? 'bg-teal-100/90 scale-[0.985]'
                        : 'hover:bg-teal-50/60 active:bg-teal-100/80 active:scale-[0.985]'
                    }`}
                  >
                    <PdfIcon />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-slate-800 truncate">{f.name}</p>
                      <div className="flex items-center gap-1.5 mt-0.5 text-[10px]">
                        <span className={`inline-flex items-center rounded-md px-1.5 py-0.5 font-medium border shrink-0 ${
                          isMine
                            ? 'bg-amber-50 border-amber-200 text-amber-800'
                            : 'bg-slate-50 border-slate-200 text-slate-600'
                        }`}>
                          รอ{ROLES[f.waitingFor] || f.waitingFor}
                        </span>
                        <span className="text-slate-400 truncate">
                          โดย {f.lastBy}
                        </span>
                      </div>
                    </div>
                    <ChevronRight />
                  </button>
                );
              }) : (
                <div className="p-6 text-center text-xs text-slate-400">
                  {dashLoading ? 'กำลังโหลดรายการรอเซ็น…' : 'ยังไม่มีเอกสารที่รอเซ็นต่อ'}
                </div>
              )}
            </div>
          </section>

          {/* ประวัติการเซ็นล่าสุด */}
          <section className="rounded-2xl bg-white border border-slate-200/80 shadow-sm overflow-hidden">
            <div className="px-4 py-2.5 border-b border-slate-100 flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900">การเซ็นล่าสุด</h3>
              <span className="rounded-md bg-slate-100 text-slate-600 px-2 py-0.5 text-[11px] font-medium tabular-nums">
                {fmtNum(dash?.totalSignatures)} รายการ
              </span>
            </div>
            <div className="divide-y divide-slate-100">
              {dash?.recent?.length ? dash.recent.map((r, i) => (
                <div key={`${r.file_id}-${r.signed_at}-${i}`} className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <p className="font-medium text-slate-800 truncate">{r.name}</p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {ROLES[r.role] || r.role} · หน้า {r.page}
                    </p>
                  </div>
                  <span className="text-[11px] text-slate-400 shrink-0 tabular-nums">
                    {new Date(r.signed_at).toLocaleString('th-TH', {
                      day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit'
                    })}
                  </span>
                </div>
              )) : (
                <div className="p-6 text-center text-xs text-slate-400">
                  {dashLoading ? 'กำลังโหลดประวัติ…' : 'ยังไม่มีประวัติการเซ็น'}
                </div>
              )}
            </div>
          </section>
          </div>
        </main>
      )}

      <div className={tab === 'batch' ? 'flex-1 min-h-0 flex flex-col overflow-hidden' : 'hidden'}>
        <Suspense fallback={<div className="flex-1 grid place-items-center text-xs text-slate-500">กำลังโหลดหน้าเซ็นเอกสาร…</div>}>
          <Signer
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
        const activeDailyDate = dailyDate || dailyData.selectedDate || '';
        const allDates = dailyData.dates || [];

        const dailyYears = [...new Set(allDates.map(d => d.date.slice(0, 4)).filter(Boolean))]
          .sort((a, b) => b.localeCompare(a));

        const monthsInSelectedYear = [...new Set(
          allDates
            .filter(d => !dailyYear || d.date.startsWith(`${dailyYear}-`))
            .map(d => d.date.slice(5, 7))
            .filter(Boolean)
        )].sort((a, b) => a.localeCompare(b));

        const filteredDates = allDates.filter(d => {
          if (dailyYear && d.date.slice(0, 4) !== dailyYear) return false;
          if (dailyMonth && d.date.slice(5, 7) !== dailyMonth) return false;
          return true;
        });

        // จัดโครงสร้าง ปี -> เดือน -> วัน
        const yearGroupsMap = new Map();
        for (const d of filteredDates) {
          const y = d.date.slice(0, 4);
          const m = d.date.slice(5, 7);
          if (!yearGroupsMap.has(y)) {
            yearGroupsMap.set(y, { year: y, total: 0, signedCount: 0, rejectedCount: 0, months: new Map() });
          }
          const yEntry = yearGroupsMap.get(y);
          yEntry.total += d.total;
          yEntry.signedCount += d.signedCount;
          yEntry.rejectedCount += d.rejectedCount;
          if (!yEntry.months.has(m)) {
            yEntry.months.set(m, { key: `${y}-${m}`, month: m, total: 0, signedCount: 0, rejectedCount: 0, days: [] });
          }
          const mEntry = yEntry.months.get(m);
          mEntry.total += d.total;
          mEntry.signedCount += d.signedCount;
          mEntry.rejectedCount += d.rejectedCount;
          mEntry.days.push(d);
        }
        const dailyTree = [...yearGroupsMap.values()]
          .sort((a, b) => b.year.localeCompare(a.year))
          .map(y => ({
            ...y,
            months: [...y.months.values()]
              .sort((a, b) => b.month.localeCompare(a.month))
              .map(m => ({ ...m, days: [...m.days].sort((a, b) => b.date.localeCompare(a.date)) }))
          }));

        const filteredTotalFiles = filteredDates.reduce((sum, d) => sum + d.total, 0);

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

        const handleYearChange = nextYear => {
          setDailyYear(nextYear);
          const validMonths = new Set(
            allDates.filter(d => !nextYear || d.date.startsWith(`${nextYear}-`)).map(d => d.date.slice(5, 7))
          );
          const nextMonth = dailyMonth && validMonths.has(dailyMonth) ? dailyMonth : '';
          if (nextMonth !== dailyMonth) setDailyMonth(nextMonth);
          const matching = allDates.filter(d =>
            (!nextYear || d.date.slice(0, 4) === nextYear) &&
            (!nextMonth || d.date.slice(5, 7) === nextMonth)
          );
          if (matching.length && !matching.some(d => d.date === activeDailyDate)) {
            setDailyDate(matching[0].date);
            loadDaily(matching[0].date);
          }
        };

        const handleMonthChange = nextMonth => {
          setDailyMonth(nextMonth);
          const matching = allDates.filter(d =>
            (!dailyYear || d.date.slice(0, 4) === dailyYear) &&
            (!nextMonth || d.date.slice(5, 7) === nextMonth)
          );
          if (matching.length && !matching.some(d => d.date === activeDailyDate)) {
            setDailyDate(matching[0].date);
            loadDaily(matching[0].date);
          }
        };

        const togglePeriod = key => {
          setDailyCollapsedPeriods(prev => ({ ...prev, [key]: !prev[key] }));
        };

        const toggleDocGroup = key => {
          setDailyCollapsedGroups(prev => ({ ...prev, [key]: !prev[key] }));
        };

        // จัดกลุ่มเอกสารในวันที่เลือก
        const docGroups = (() => {
          const items = dailyData.items || [];
          if (!items.length || dailyGroupBy === 'none') return [];

          if (dailyGroupBy === 'status') {
            const defs = [
              { id: 'unsigned', label: 'ยังไม่มีใครเซ็น', tone: 'bg-slate-100 text-slate-700 border-slate-200', dot: 'bg-slate-400' },
              { id: 'wait_head', label: 'รอหัวหน้าเซ็น', tone: 'bg-amber-50 text-amber-800 border-amber-200/80', dot: 'bg-amber-500' },
              { id: 'wait_pcqi', label: 'รอ PCQI เซ็น', tone: 'bg-sky-50 text-sky-800 border-sky-200/80', dot: 'bg-sky-500' },
              { id: 'completed', label: 'อนุมัติครบ', tone: 'bg-emerald-50 text-emerald-800 border-emerald-200/80', dot: 'bg-emerald-500' },
              { id: 'rejected', label: 'ไม่อนุมัติ', tone: 'bg-rose-50 text-rose-700 border-rose-200/80', dot: 'bg-rose-500' }
            ];
            const buckets = new Map(defs.map(def => [def.id, { ...def, key: `status:${def.id}`, files: [], signedCount: 0, rejectedCount: 0 }]));
            for (const f of items) {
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

          // ค่าเริ่มต้น: จัดกลุ่มตามโฟลเดอร์
          const map = new Map();
          for (const f of items) {
            const label = f.folderPath || 'โฟลเดอร์หลัก (PDF)';
            const key = `folder:${label}`;
            if (!map.has(key)) {
              map.set(key, { key, label, files: [], signedCount: 0, rejectedCount: 0, isFolder: true });
            }
            const g = map.get(key);
            g.files.push(f);
            if (f.status === 'completed') g.signedCount++;
            if (f.status === 'rejected') g.rejectedCount++;
          }
          return [...map.values()].sort((a, b) => a.label.localeCompare(b.label, 'th'));
        })();

        const renderDailyFileRow = f => {
          const uniqueRoles = [...new Set(f.roles || [])];
          return (
            <button
              key={f.id}
              type="button"
              onClick={() => handleFileClick(f)}
              className="w-full text-left px-4 py-2.5 flex items-center gap-3 hover:bg-teal-50/60 active:bg-teal-100/80 transition-colors"
            >
              <PdfIcon />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-slate-800 truncate" title={f.name}>{f.name}</p>
                {dailyGroupBy !== 'folder' && f.folderPath && (
                  <p className="text-[10px] text-slate-400 truncate mt-0.5" title={f.folderPath}>
                    {f.folderPath}
                  </p>
                )}
                <div className="flex flex-wrap items-center gap-1 mt-0.5">
                  {f.status === 'rejected' ? (
                    <span className="inline-flex items-center rounded-md bg-rose-50 border border-rose-200/80 px-1.5 py-0.5 text-[10px] font-medium text-rose-700">
                      ไม่อนุมัติ{f.rejection?.name ? ` (${f.rejection.name})` : ''}
                    </span>
                  ) : f.status === 'completed' ? (
                    <span className="inline-flex items-center rounded-md bg-emerald-50 border border-emerald-200/80 px-1.5 py-0.5 text-[10px] font-medium text-emerald-800">
                      อนุมัติครบ
                    </span>
                  ) : (
                    <>
                      {(uniqueRoles as string[]).map(r => (
                        <span key={r} className="inline-flex items-center rounded-md bg-teal-50 border border-teal-200/70 px-1.5 py-0.5 text-[10px] font-medium text-teal-800">
                          {ROLES[r]}เซ็นแล้ว
                        </span>
                      ))}
                      {!uniqueRoles.includes('HEAD') && (
                        <span className="inline-flex items-center rounded-md bg-amber-50 border border-amber-200/70 px-1.5 py-0.5 text-[10px] font-medium text-amber-800">
                          รอหัวหน้า
                        </span>
                      )}
                      {!uniqueRoles.includes('PCQI') && (
                        <span className="inline-flex items-center rounded-md bg-sky-50 border border-sky-200/70 px-1.5 py-0.5 text-[10px] font-medium text-sky-800">
                          รอ PCQI
                        </span>
                      )}
                    </>
                  )}
                  {f.lastAt && (
                    <span className="text-[10px] text-slate-400 tabular-nums ml-0.5">
                      {new Date(f.lastAt).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })} น.
                    </span>
                  )}
                </div>
              </div>
              <ChevronRight />
            </button>
          );
        };

        return (
          <main className="flex-1 min-h-0 w-full px-3 sm:px-6 py-3 sm:py-4 flex flex-col gap-3 overflow-hidden">
            {/* แถบตัวกรอง: ปี / เดือน / วันที่ */}
            <div className="shrink-0 rounded-2xl bg-white border border-slate-200/80 shadow-sm px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-semibold text-slate-700">ปี:</span>
                  <select
                    aria-label="กรองตามปี"
                    value={dailyYear}
                    onChange={e => handleYearChange(e.target.value)}
                    className="rounded-lg border border-slate-200 bg-slate-50/80 hover:bg-white px-2.5 h-8 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                  >
                    <option value="">ทุกปี</option>
                    {dailyYears.map(y => (
                      <option key={y} value={y}>{Number(y) + 543}</option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-semibold text-slate-700">เดือน:</span>
                  <select
                    aria-label="กรองตามเดือน"
                    value={dailyMonth}
                    onChange={e => handleMonthChange(e.target.value)}
                    className="rounded-lg border border-slate-200 bg-slate-50/80 hover:bg-white px-2.5 h-8 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                  >
                    <option value="">ทุกเดือน</option>
                    {MONTHS.filter(([m]) => !dailyYear || monthsInSelectedYear.includes(m)).map(([m, label]) => (
                      <option key={m} value={m}>{label}</option>
                    ))}
                  </select>
                </div>

                <span className="hidden sm:inline-block w-px h-5 bg-slate-200" aria-hidden="true" />

                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-semibold text-slate-700">วันที่:</span>
                  <input
                    type="date"
                    aria-label="เลือกวันที่"
                    value={activeDailyDate}
                    onChange={e => selectDailyDate(e.target.value)}
                    className="rounded-lg border border-slate-200 bg-slate-50/80 focus:bg-white px-2.5 h-8 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => selectDailyDate(todayBangkok())}
                  className={ghostBtn + ' h-8 px-2.5 text-xs'}
                >
                  วันนี้
                </button>

                {(dailyYear || dailyMonth) && (
                  <button
                    type="button"
                    onClick={() => { setDailyYear(''); setDailyMonth(''); }}
                    className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white hover:bg-rose-50 hover:border-rose-200 hover:text-rose-600 text-slate-500 px-2.5 h-8 text-xs font-medium transition-colors"
                    title="ล้างตัวกรองปีและเดือน"
                  >
                    ล้าง
                  </button>
                )}
              </div>

              <span className="text-xs text-slate-500 tabular-nums">
                {dailyYear || dailyMonth
                  ? `${dailyMonth ? `${MONTH_FULL[dailyMonth]} ` : ''}${dailyYear ? Number(dailyYear) + 543 : 'ทุกปี'} · ${fmtNum(filteredDates.length)} วัน · ${fmtNum(filteredTotalFiles)} ไฟล์`
                  : `${dailyData.selectedDate ? formatThaiDate(dailyData.selectedDate) : '-'} · ${fmtNum(dailyData.items.length)} ไฟล์`}
              </span>
            </div>

            <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-3 gap-3 overflow-hidden">
              {/* ซ้าย: รายชื่อแยกตาม ปี -> เดือน -> วัน */}
              <section className="rounded-2xl bg-white border border-slate-200/80 shadow-sm flex flex-col min-h-[160px] max-h-60 lg:max-h-none overflow-hidden">
                <div className="px-4 py-2.5 border-b border-slate-100 flex items-center justify-between shrink-0">
                  <h3 className="text-xs font-bold text-slate-800">แยกตามปี / เดือน / วัน</h3>
                  <span className="text-[10px] font-medium text-slate-500 bg-slate-100 rounded-md px-1.5 py-0.5 tabular-nums">
                    {fmtNum(filteredDates.length)} วัน
                  </span>
                </div>
                <div className="flex-1 min-h-0 overflow-y-auto thin-scroll p-2 space-y-2">
                  {dailyLoading && !allDates.length ? (
                    <p className="p-4 text-center text-xs text-slate-400">กำลังโหลดข้อมูลรายวัน…</p>
                  ) : dailyTree.length === 0 ? (
                    <p className="p-4 text-center text-xs text-slate-400">ไม่พบบันทึกเอกสารในช่วงที่เลือก</p>
                  ) : dailyTree.map(yGroup => {
                    const yCollapsed = !!dailyCollapsedPeriods[`y:${yGroup.year}`];
                    return (
                      <div key={yGroup.year} className="rounded-xl border border-slate-200/70 overflow-hidden bg-slate-50/40">
                        <button
                          type="button"
                          onClick={() => togglePeriod(`y:${yGroup.year}`)}
                          className="w-full px-3 py-2 bg-slate-100/80 hover:bg-slate-100 flex items-center justify-between gap-2 text-left transition-colors"
                        >
                          <div className="flex items-center gap-1.5 min-w-0">
                            <svg className={`w-3.5 h-3.5 text-slate-500 shrink-0 transition-transform ${yCollapsed ? '-rotate-90' : ''}`} viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                              <path fillRule="evenodd" d="M5.23 7.21a.75.75 0 0 1 1.06.02L10 11.168l3.71-3.938a.75.75 0 1 1 1.08 1.04l-4.25 4.5a.75.75 0 0 1-1.08 0l-4.25-4.5a.75.75 0 0 1 .02-1.06Z" clipRule="evenodd" />
                            </svg>
                            <span className="text-xs font-bold text-slate-800">ปี {Number(yGroup.year) + 543}</span>
                          </div>
                          <div className="flex items-center gap-1 shrink-0 text-[10px] font-bold tabular-nums">
                            <span className="px-1.5 py-0.5 rounded-md bg-white text-slate-700 border border-slate-200/70">
                              {fmtNum(yGroup.total)}
                            </span>
                            {yGroup.signedCount > 0 && (
                              <span className="px-1.5 py-0.5 rounded-md bg-emerald-50 text-emerald-800">
                                ✓ {fmtNum(yGroup.signedCount)}
                              </span>
                            )}
                            {yGroup.rejectedCount > 0 && (
                              <span className="px-1.5 py-0.5 rounded-md bg-rose-50 text-rose-700">
                                × {fmtNum(yGroup.rejectedCount)}
                              </span>
                            )}
                          </div>
                        </button>

                        {!yCollapsed && (
                          <div className="p-1.5 space-y-1.5">
                            {yGroup.months.map(mGroup => {
                              const mCollapsed = !!dailyCollapsedPeriods[`m:${mGroup.key}`];
                              return (
                                <div key={mGroup.key} className="rounded-lg bg-white border border-slate-100 overflow-hidden">
                                  <button
                                    type="button"
                                    onClick={() => togglePeriod(`m:${mGroup.key}`)}
                                    className="w-full px-2.5 py-1.5 hover:bg-slate-50 flex items-center justify-between gap-2 text-left transition-colors"
                                  >
                                    <div className="flex items-center gap-1.5 min-w-0">
                                      <svg className={`w-3 h-3 text-slate-400 shrink-0 transition-transform ${mCollapsed ? '-rotate-90' : ''}`} viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                                        <path fillRule="evenodd" d="M5.23 7.21a.75.75 0 0 1 1.06.02L10 11.168l3.71-3.938a.75.75 0 1 1 1.08 1.04l-4.25 4.5a.75.75 0 0 1-1.08 0l-4.25-4.5a.75.75 0 0 1 .02-1.06Z" clipRule="evenodd" />
                                      </svg>
                                      <span className="text-[11px] font-semibold text-teal-800 truncate">
                                        {MONTH_FULL[mGroup.month] || mGroup.month} ({fmtNum(mGroup.days.length)} วัน)
                                      </span>
                                    </div>
                                    <div className="flex items-center gap-1 shrink-0 text-[10px] font-semibold tabular-nums">
                                      <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">{fmtNum(mGroup.total)}</span>
                                      {mGroup.signedCount > 0 && (
                                        <span className="px-1 py-0.5 rounded bg-emerald-50 text-emerald-800">✓{fmtNum(mGroup.signedCount)}</span>
                                      )}
                                      {mGroup.rejectedCount > 0 && (
                                        <span className="px-1 py-0.5 rounded bg-rose-50 text-rose-700">×{fmtNum(mGroup.rejectedCount)}</span>
                                      )}
                                    </div>
                                  </button>

                                  {!mCollapsed && (
                                    <div className="px-1.5 pb-1.5 pt-0.5 space-y-1">
                                      {mGroup.days.map(d => {
                                        const active = activeDailyDate === d.date;
                                        return (
                                          <button
                                            key={d.date}
                                            type="button"
                                            onClick={() => { setDailyDate(d.date); loadDaily(d.date); }}
                                            className={`w-full text-left rounded-lg border px-2.5 py-1.5 flex items-center justify-between gap-2 transition-colors ${
                                              active
                                                ? 'bg-teal-700 text-white border-teal-700 shadow-sm'
                                                : 'bg-white text-slate-700 border-transparent hover:bg-teal-50/60'
                                            }`}
                                          >
                                            <span className="text-xs font-medium truncate">{formatThaiDate(d.date)}</span>
                                            <div className="flex items-center gap-1 shrink-0 text-[10px] font-bold tabular-nums">
                                              <span className={`px-1.5 py-0.5 rounded-md ${active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-700'}`}>
                                                {fmtNum(d.total)}
                                              </span>
                                              {d.signedCount > 0 && (
                                                <span className={`px-1.5 py-0.5 rounded-md ${active ? 'bg-emerald-400/30 text-white' : 'bg-emerald-50 text-emerald-800'}`}>
                                                  ✓ {fmtNum(d.signedCount)}
                                                </span>
                                              )}
                                              {d.rejectedCount > 0 && (
                                                <span className={`px-1.5 py-0.5 rounded-md ${active ? 'bg-rose-400/30 text-white' : 'bg-rose-50 text-rose-700'}`}>
                                                  × {fmtNum(d.rejectedCount)}
                                                </span>
                                              )}
                                            </div>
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
              </section>

              {/* ขวา: เอกสารในวันที่เลือก (จัดกลุ่มได้) */}
              <section className="lg:col-span-2 rounded-2xl bg-white border border-slate-200/80 shadow-sm flex flex-col min-h-0 overflow-hidden">
                <div className="px-4 py-2.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2 shrink-0">
                  <div className="flex items-center gap-2 min-w-0">
                    <h3 className="text-xs font-bold text-slate-800 truncate">
                      เอกสารวันที่ {formatThaiDate(activeDailyDate)}
                    </h3>
                    <span className="text-[11px] text-slate-500 tabular-nums shrink-0">
                      {fmtNum(dailyData.items.length)} รายการ
                      {dailyGroupBy !== 'none' && docGroups.length > 0 ? ` · ${fmtNum(docGroups.length)} กลุ่ม` : ''}
                    </span>
                  </div>
                  <div className="inline-flex items-center rounded-lg bg-slate-100 p-0.5 gap-0.5 shrink-0" role="group" aria-label="จัดกลุ่มเอกสาร">
                    {[
                      { id: 'folder', label: 'ตามโฟลเดอร์' },
                      { id: 'status', label: 'ตามสถานะ' },
                      { id: 'none', label: 'ทั้งหมด' }
                    ].map(opt => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setDailyGroupBy(opt.id)}
                        className={`px-2.5 h-7 rounded-md text-[11px] font-medium transition-colors ${
                          dailyGroupBy === opt.id
                            ? 'bg-white text-teal-800 shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="flex-1 min-h-0 overflow-y-auto thin-scroll">
                  {dailyLoading ? (
                    <div className="p-8 text-center text-xs text-teal-700 flex items-center justify-center gap-2">
                      <RefreshIcon spin />
                      <span>กำลังโหลดรายการเอกสาร…</span>
                    </div>
                  ) : dailyData.items.length === 0 ? (
                    <div className="p-10 text-center text-xs text-slate-400">
                      ไม่มีบันทึกเอกสารในวันที่เลือก
                    </div>
                  ) : dailyGroupBy === 'none' ? (
                    <div className="divide-y divide-slate-100">
                      {dailyData.items.map(renderDailyFileRow)}
                    </div>
                  ) : (
                    <div className="p-2.5 space-y-2.5">
                      {docGroups.map(g => {
                        const collapsed = !!dailyCollapsedGroups[g.key];
                        return (
                          <div key={g.key} className="rounded-xl border border-slate-200/80 overflow-hidden bg-white">
                            <button
                              type="button"
                              onClick={() => toggleDocGroup(g.key)}
                              className="w-full px-3.5 py-2 bg-slate-50/90 hover:bg-slate-100/80 border-b border-slate-100 flex items-center justify-between gap-2 text-left transition-colors"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <svg className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform ${collapsed ? '-rotate-90' : ''}`} viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                                  <path fillRule="evenodd" d="M5.23 7.21a.75.75 0 0 1 1.06.02L10 11.168l3.71-3.938a.75.75 0 1 1 1.08 1.04l-4.25 4.5a.75.75 0 0 1-1.08 0l-4.25-4.5a.75.75 0 0 1 .02-1.06Z" clipRule="evenodd" />
                                </svg>
                                {g.isFolder ? (
                                  <FolderIcon />
                                ) : (
                                  <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${g.dot}`} aria-hidden="true" />
                                )}
                                <span className="text-xs font-bold text-slate-800 truncate" title={g.label}>{g.label}</span>
                              </div>
                              <div className="flex items-center gap-1 shrink-0 text-[10px] font-bold tabular-nums">
                                <span className="px-1.5 py-0.5 rounded-md bg-white border border-slate-200/80 text-slate-700">
                                  {fmtNum(g.files.length)} ไฟล์
                                </span>
                                {g.isFolder && g.signedCount > 0 && (
                                  <span className="px-1.5 py-0.5 rounded-md bg-emerald-50 text-emerald-800">
                                    ✓ {fmtNum(g.signedCount)}
                                  </span>
                                )}
                                {g.isFolder && g.rejectedCount > 0 && (
                                  <span className="px-1.5 py-0.5 rounded-md bg-rose-50 text-rose-700">
                                    × {fmtNum(g.rejectedCount)}
                                  </span>
                                )}
                              </div>
                            </button>
                            {!collapsed && (
                              <div className="divide-y divide-slate-100">
                                {g.files.map(renderDailyFileRow)}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </section>
            </div>
          </main>
        );
      })()}

      {tab === 'profile' && (
        <main className="flex-1 min-h-0 w-full px-3 sm:px-6 py-3 sm:py-4 overflow-y-auto thin-scroll space-y-3">
          <section className="rounded-2xl bg-white border border-slate-200/80 shadow-sm p-5 flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-teal-600 to-teal-800 text-white text-xl font-bold grid place-items-center shrink-0 shadow-sm">
              {(user.name || user.username || 'U').slice(0, 1).toUpperCase()}
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-slate-900 truncate">{user.name}</h2>
              <p className="text-xs text-slate-500 truncate">ชื่อผู้ใช้: {user.username}</p>
              <span className="inline-flex items-center rounded-lg bg-teal-50 border border-teal-200/80 px-2 py-0.5 text-[11px] font-medium text-teal-800 mt-1">
                {ROLES[user.role]}
              </span>
            </div>
          </section>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 items-start">

          <form onSubmit={saveProfile} className="rounded-2xl bg-white border border-slate-200/80 shadow-sm p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900">ตั้งค่าข้อมูลผู้ใช้</h3>
              <span className="text-[11px] text-slate-400">บันทึกลงฐานข้อมูลอัตโนมัติ</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              <label className="block space-y-1">
                <span className="text-slate-600 font-medium">ชื่อ</span>
                <input
                  className={fieldCls}
                  placeholder="กรอกชื่อ"
                  value={profileForm.firstName}
                  onChange={e => setProfileForm(f => ({ ...f, firstName: e.target.value }))}
                />
              </label>
              <label className="block space-y-1">
                <span className="text-slate-600 font-medium">นามสกุล</span>
                <input
                  className={fieldCls}
                  placeholder="กรอกนามสกุล"
                  value={profileForm.lastName}
                  onChange={e => setProfileForm(f => ({ ...f, lastName: e.target.value }))}
                />
              </label>
              <div className="rounded-xl bg-slate-50 border border-slate-200/70 px-3 py-2">
                <p className="text-slate-400 text-[10px]">ชื่อผู้ใช้</p>
                <p className="font-medium text-slate-800 mt-0.5">{user.username}</p>
              </div>
              <div className="rounded-xl bg-slate-50 border border-slate-200/70 px-3 py-2">
                <p className="text-slate-400 text-[10px]">บทบาท</p>
                <p className="font-medium text-slate-800 mt-0.5">{ROLES[user.role]}</p>
              </div>
            </div>
            <div className="flex items-center justify-between gap-2 pt-1">
              <p role="status" className={`text-xs font-medium min-h-4 ${profileMsg.includes('ไม่') ? 'text-rose-600' : 'text-teal-700'}`}>
                {profileMsg}
              </p>
              <button type="submit" disabled={profileSaving} className={primaryBtn + ' h-9 px-4 text-xs shrink-0'}>
                {profileSaving ? 'กำลังบันทึก…' : 'บันทึกข้อมูล'}
              </button>
            </div>
          </form>

          <section className="rounded-2xl bg-white border border-slate-200/80 shadow-sm p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900">ลายเซ็นที่บันทึกไว้ ({savedSigs.length}/3)</h3>
              <button
                type="button"
                disabled={savedSigs.length >= 3}
                onClick={() => setProfilePadOpen(true)}
                className={ghostBtn + ' h-8 px-3 text-xs text-teal-800 border-teal-200 hover:bg-teal-50 disabled:text-slate-400 disabled:border-slate-200 disabled:hover:bg-white'}
              >
                {savedSigs.length >= 3 ? 'เต็มแล้ว (3/3)' : '+ เพิ่มลายเซ็น'}
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {[0, 1, 2].map(idx => {
                const item = savedSigs[idx];
                return item ? (
                  <div key={idx} className="relative h-20 rounded-xl border border-slate-200 bg-slate-50/70 p-2 flex items-center justify-center">
                    <img src={item} alt={`ลายเซ็น ${idx + 1}`} className="max-h-full max-w-full object-contain" />
                    <button
                      type="button"
                      onClick={() => setDeleteProfileSigIdx(idx)}
                      aria-label={`ลบลายเซ็นที่ ${idx + 1}`}
                      className="absolute -top-1.5 -right-1.5 w-6 h-6 rounded-full bg-white border border-rose-200 text-rose-600 hover:bg-rose-50 text-xs leading-none grid place-items-center shadow-sm"
                    >
                      ×
                    </button>
                  </div>
                ) : (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setProfilePadOpen(true)}
                    className="h-20 rounded-xl border border-dashed border-slate-300 bg-slate-50/50 hover:bg-teal-50/50 hover:border-teal-300 grid place-items-center text-[11px] text-slate-400 hover:text-teal-700"
                  >
                    + ว่าง {idx + 1}
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] text-slate-400">
              {savedSigs.length >= 3
                ? 'ลายเซ็นครบ 3/3 แล้ว กรุณาลบของเดิมก่อนเพิ่มลายเซ็นใหม่'
                : 'ลายเซ็นที่บันทึกที่นี่จะซิงค์กับฐานข้อมูลและใช้ได้ทั้งคอมและมือถือ'}
            </p>
          </section>

          <section className="sm:hidden rounded-2xl bg-white border border-rose-200/80 shadow-sm p-4 flex items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-rose-700">ออกจากระบบ</h3>
              <p className="text-xs text-slate-500">ออกจากบัญชี {user.username} บนอุปกรณ์นี้</p>
            </div>
            <button type="button" onClick={() => setLogoutConfirm(true)} className={dangerBtn + ' shrink-0'}>
              ออกจากระบบ
            </button>
          </section>
          </div>
        </main>
      )}

      {tab === 'docs' && (
      <main className="flex-1 min-h-0 w-full px-3 sm:px-6 py-3 sm:py-4 flex flex-col gap-2">
        <div className="shrink-0 rounded-xl sm:rounded-2xl bg-white/95 backdrop-blur border border-slate-200/80 shadow-sm px-2.5 py-2 space-y-1.5">
          <div className="flex items-center gap-1.5">
            {breadcrumbs.length > 1 && (
              <button
                type="button"
                aria-label="ย้อนกลับหนึ่งชั้น"
                title={`กลับไปที่ ${breadcrumbs[breadcrumbs.length - 2].name}`}
                onClick={() => openFolder(breadcrumbs[breadcrumbs.length - 2].id)}
                className="shrink-0 w-7 h-7 rounded-lg border border-slate-200 bg-white hover:bg-teal-50 hover:border-teal-200 hover:text-teal-800 text-slate-600 grid place-items-center"
              >
                <svg className="w-3.5 h-3.5" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                  <path fillRule="evenodd" d="M12.78 15.78a.75.75 0 0 1-1.06 0l-5.25-5.25a.75.75 0 0 1 0-1.06l5.25-5.25a.75.75 0 1 1 1.06 1.06L8.06 10l4.72 4.72a.75.75 0 0 1 0 1.06Z" clipRule="evenodd" />
                </svg>
              </button>
            )}

            <nav
              aria-label="ตำแหน่งโฟลเดอร์"
              className="flex-1 min-w-0 flex items-center justify-start gap-0.5 overflow-hidden rounded-lg border border-slate-200/70 bg-slate-50/80 px-1.5 h-7 text-[11px] sm:text-xs"
            >
              {breadcrumbs.length > 0 ? breadcrumbs.map((b, i) => {
                const isLast = i === breadcrumbs.length - 1;
                const isFirst = i === 0;
                return (
                  <span key={b.id} className={`flex items-center gap-0.5 ${isLast ? 'min-w-0 flex-1' : 'min-w-0 shrink'}`}>
                    {i > 0 && <ChevronRight />}
                    <button
                      type="button"
                      title={b.name}
                      onClick={() => !isLast && openFolder(b.id)}
                      className={`inline-flex items-center gap-1 rounded-md px-1.5 h-5 min-w-0 max-w-full whitespace-nowrap ${
                        isLast
                          ? 'bg-white border border-teal-200/80 text-teal-800 font-semibold shadow-[0_1px_1px_rgba(0,0,0,0.03)] cursor-default'
                          : 'text-slate-600 hover:bg-white hover:text-slate-900'
                      }`}
                    >
                      {isFirst && (
                        <svg className="w-3 h-3 shrink-0 text-teal-700" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                          <path d="M2 5.5A2.5 2.5 0 0 1 4.5 3h3.379a2.5 2.5 0 0 1 1.768.732l.621.622a1 1 0 0 0 .707.292H15.5A2.5 2.5 0 0 1 18 7.146V14.5A2.5 2.5 0 0 1 15.5 17h-11A2.5 2.5 0 0 1 2 14.5v-9Z" />
                        </svg>
                      )}
                      <span className="truncate">{b.name}</span>
                    </button>
                  </span>
                );
              }) : (
                <span className="px-1.5 text-slate-400">PDF</span>
              )}
            </nav>
          </div>

          <div className="flex items-center gap-1.5">
            <div className="relative flex-1 min-w-0">
              <span className="absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none">
                <SearchIcon />
              </span>
              <input
                className="w-full rounded-lg border border-slate-200 bg-slate-50/80 focus:bg-white pl-8 pr-7 h-8 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600 transition-colors"
                placeholder="ค้นหาโฟลเดอร์หรือไฟล์ PDF…"
                value={query}
                onChange={e => setQuery(e.target.value)}
              />
              {query && (
                <button
                  type="button"
                  aria-label="ล้างคำค้นหา"
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 grid place-items-center text-xs"
                  onClick={() => setQuery('')}
                >
                  ×
                </button>
              )}
            </div>

            {/* มือถือ: ปุ่มเปิดตัวกรอง + ปุ่มเลือกหลายไฟล์ อยู่แถวเดียวกันนิ่งๆ */}
            <button
              type="button"
              onClick={() => setFilterOpen(true)}
              className={`sm:hidden shrink-0 inline-flex items-center justify-center gap-1 rounded-lg border px-2.5 h-8 text-xs font-medium whitespace-nowrap transition-colors ${
                filterYear || filterMonth || sortBy !== 'name_asc' || statusFilter !== 'all'
                  ? 'bg-teal-50 border-teal-300 text-teal-900'
                  : 'bg-slate-50 border-slate-200 text-slate-700'
              }`}
              title="ตัวกรอง"
            >
              <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M3 5h18l-7 8v6l-4-2v-4L3 5Z" />
              </svg>
              <span>กรอง</span>
              {(filterYear || filterMonth || statusFilter !== 'all') && (
                <span className="w-1.5 h-1.5 rounded-full bg-teal-600 shrink-0" />
              )}
            </button>

            <button
              type="button"
              disabled={isReadOnlyStatus || visibleFiles.length === 0}
              onClick={() => {
                if (selectMode) {
                  setSelectMode(false);
                  setSelectedBatch(prev => prev.filter(x => x.isLocal));
                } else {
                  setSelectMode(true);
                }
              }}
              className={`sm:hidden w-[72px] shrink-0 inline-flex items-center justify-center rounded-lg border px-2 h-8 text-xs font-medium whitespace-nowrap transition-colors disabled:opacity-35 ${
                selectMode
                  ? 'bg-teal-700 text-white border-teal-700'
                  : 'bg-teal-50/80 text-teal-800 border-teal-200'
              }`}
            >
              {selectMode ? 'ยกเลิก' : 'เลือก'}
            </button>

            {/* จอคอม: ล็อกความกว้างทุกช่องให้อยู่ 1 แถวพอดี ไม่เลื่อนไม่ขยับ */}
            <div className="hidden sm:flex items-center gap-1.5 shrink-0">
              <select
                aria-label="เรียงจาก"
                className="w-[88px] rounded-lg border border-slate-200 bg-slate-50/80 hover:bg-white px-2 h-8 text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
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
                className="w-[74px] rounded-lg border border-slate-200 bg-slate-50/80 hover:bg-white px-2 h-8 text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                value={filterYear}
                onChange={e => { setPageIdx(0); setFilterYear(e.target.value); }}
              >
                <option value="">ทุกปี</option>
                {availableYears.map(y => <option key={y} value={y}>{Number(y) + 543}</option>)}
              </select>

              <select
                aria-label="กรองตามเดือน"
                className="w-[78px] rounded-lg border border-slate-200 bg-slate-50/80 hover:bg-white px-2 h-8 text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                value={filterMonth}
                onChange={e => { setPageIdx(0); setFilterMonth(e.target.value); }}
              >
                <option value="">ทุกเดือน</option>
                {MONTHS.map(([m, label]) => <option key={m} value={m}>{label}</option>)}
              </select>

              <button
                type="button"
                disabled={!filterYear && !filterMonth && !query && statusFilter === defaultStatus}
                onClick={() => { setPageIdx(0); setQuery(''); setFilterYear(''); setFilterMonth(''); changeStatus(defaultStatus); }}
                className="w-[50px] shrink-0 inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white hover:bg-rose-50 hover:border-rose-200 hover:text-rose-600 text-slate-500 h-8 text-xs font-medium disabled:opacity-35 disabled:hover:bg-white disabled:hover:border-slate-200 disabled:hover:text-slate-500 transition-colors"
                title="ล้างตัวกรองทั้งหมด"
              >
                ล้าง
              </button>

              <span className="w-px h-5 bg-slate-200 shrink-0" aria-hidden="true" />

              <button
                type="button"
                disabled={isReadOnlyStatus || visibleFiles.length === 0}
                onClick={() => {
                  if (selectMode) {
                    setSelectMode(false);
                    setSelectedBatch(prev => prev.filter(x => x.isLocal));
                  } else {
                    setSelectMode(true);
                  }
                }}
                className={`w-[100px] shrink-0 inline-flex items-center justify-center rounded-lg border px-2 h-8 text-xs font-medium whitespace-nowrap transition-colors disabled:opacity-35 disabled:hover:bg-teal-50/70 ${
                  selectMode
                    ? 'bg-teal-700 text-white border-teal-700 shadow-sm'
                    : 'bg-teal-50/70 text-teal-800 border-teal-200 hover:bg-teal-100'
                }`}
              >
                {selectMode ? 'ยกเลิกเลือก' : 'เลือกหลายไฟล์'}
              </button>
            </div>
          </div>

          {/* แถวตัวเลือกสถานะ (แสดงชัดเจน พร้อมจำนวนตัวเลข เลือกอัตโนมัติตามบทบาท) */}
          <div className="flex items-center gap-1 overflow-x-auto thin-scroll" role="radiogroup" aria-label="ตัวเลือกสถานะเอกสาร">
            {STATUS_OPTIONS.map(opt => {
              const active = statusFilter === opt.id;
              const count = statusCounts && opt.id in statusCounts ? statusCounts[opt.id] : null;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => changeStatus(opt.id)}
                  className={`shrink-0 inline-flex items-center gap-1.5 rounded-lg border px-2.5 h-7 text-[11px] font-medium whitespace-nowrap transition-colors ${
                    active ? opt.active : opt.idle
                  }`}
                >
                  <span>{opt.label}</span>
                  {count !== null && (
                    <span className={`px-1.5 py-0 rounded-md text-[10px] font-bold tabular-nums leading-[18px] ${
                      active ? 'bg-white/25 text-white' : 'bg-slate-100 text-slate-600'
                    }`}>
                      {fmtNum(count)}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* แถบทางลัดโฟลเดอร์ที่ปักหมุดในหน้าเอกสาร */}
          {pinnedItems.length > 0 && (
            <div className="flex items-center gap-1.5 overflow-x-auto thin-scroll pt-1 border-t border-slate-100">
              <span className="shrink-0 inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 mr-0.5">
                <PinIcon filled />
                <span>โฟลเดอร์ปักหมุด:</span>
              </span>
              {pinnedItems.map(p => (
                <div
                  key={p.id}
                  className="shrink-0 inline-flex items-center rounded-lg border border-amber-200 bg-amber-50/70 hover:bg-amber-100/70 text-amber-950 overflow-hidden h-7 max-w-[200px]"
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
          )}

          {selectMode && visibleFiles.length > 0 && (
            <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 bg-slate-50/60 -mx-2.5 sm:-mx-3 -mb-2 px-2.5 sm:px-3 pb-2 rounded-b-2xl overflow-x-auto thin-scroll">
              <div className="flex items-center gap-1 shrink-0">
                <span className="text-[11px] font-medium text-slate-500 shrink-0 mr-0.5">เลือก:</span>
                {[5, 10, 20].map(n => (
                  <button
                    key={n}
                    type="button"
                    disabled={selectingAll}
                    onClick={() => selectFirstN(visibleFiles, n)}
                    className="w-8 rounded-lg border border-slate-200 bg-white hover:bg-teal-50 hover:border-teal-300 hover:text-teal-900 h-7 text-[11px] font-medium whitespace-nowrap tabular-nums disabled:opacity-40 transition-colors"
                  >
                    {n}
                  </button>
                ))}
                <button
                  type="button"
                  disabled={selectingAll}
                  onClick={() => selectFirstN(visibleFiles, visibleFiles.length)}
                  className="min-w-[78px] rounded-lg border border-slate-200 bg-white hover:bg-teal-50 hover:border-teal-300 hover:text-teal-900 px-2 h-7 text-[11px] font-medium whitespace-nowrap tabular-nums disabled:opacity-40 transition-colors"
                >
                  หน้านี้ ({visibleFiles.length})
                </button>
                <button
                  type="button"
                  disabled={selectingAll || selectedBatch.length >= MAX_BATCH}
                  onClick={selectAllAcrossPages}
                  className="min-w-[112px] inline-flex items-center justify-center gap-1 rounded-lg border border-teal-200 bg-teal-50 hover:bg-teal-100 text-teal-900 px-2 h-7 text-[11px] font-medium whitespace-nowrap tabular-nums disabled:opacity-40 transition-colors"
                  title={`ดึงไฟล์จากทุกหน้าในโฟลเดอร์นี้ตามตัวกรองปัจจุบัน (สูงสุด ${MAX_BATCH} ไฟล์)`}
                >
                  {selectingAll && (
                    <span className="w-2.5 h-2.5 rounded-full border-[1.5px] border-teal-300 border-t-teal-700 animate-spin shrink-0" />
                  )}
                  <span>{selectingAll ? 'กำลังดึง…' : `ทุกหน้า (${fmtNum(MAX_BATCH)})`}</span>
                </button>
                <button
                  type="button"
                  disabled={!selectedBatch.length || selectingAll}
                  onClick={() => setSelectedBatch([])}
                  className="w-11 rounded-lg border border-slate-200 bg-white hover:bg-rose-50 hover:border-rose-200 hover:text-rose-600 h-7 text-[11px] text-slate-500 disabled:opacity-35 whitespace-nowrap transition-colors"
                >
                  ล้าง
                </button>
              </div>
              <button
                type="button"
                disabled={!selectedBatch.length || selectingAll}
                onClick={() => {
                  setSelectMode(false);
                  setTab('batch');
                }}
                className="min-w-[136px] shrink-0 inline-flex items-center justify-center rounded-lg bg-teal-700 hover:bg-teal-800 text-white px-3 h-7 text-[11px] font-semibold disabled:opacity-40 shadow-sm whitespace-nowrap tabular-nums transition-colors"
              >
                เซ็นเอกสาร ({fmtNum(selectedBatch.length)}/{fmtNum(MAX_BATCH)})
              </button>
            </div>
          )}
        </div>

        {msg && (
          <div className="fixed bottom-16 left-1/2 -translate-x-1/2 z-30 px-3 w-full max-w-md flex justify-center pointer-events-none">
            <div role="status" className="pointer-events-auto text-xs font-medium text-white bg-teal-900/92 backdrop-blur-md border border-teal-800 rounded-full shadow-lg px-3.5 py-1.5 flex items-center gap-2.5">
              <span>{msg}</span>
              <button className="text-teal-200 hover:text-white font-semibold leading-none" onClick={() => setMsg('')} aria-label="ปิดแจ้งเตือน">×</button>
            </div>
          </div>
        )}

        <section className="flex-1 min-h-0 rounded-2xl bg-white border border-slate-200/80 shadow-sm overflow-hidden flex flex-col relative">
          {loading && (
            <div className="h-0.5 w-full bg-teal-100 overflow-hidden shrink-0">
              <div className="h-full w-1/3 bg-teal-600 animate-pulse rounded-full" />
            </div>
          )}
          <div ref={listRef} className="flex-1 min-h-0 overflow-y-auto thin-scroll p-2">
            {loading && !folders.length && !files.length && (
              <div className="p-2 space-y-1.5">
                <div className="flex items-center justify-center gap-2 py-2 text-xs font-medium text-teal-700">
                  <RefreshIcon spin />
                  <span>กำลังโหลดข้อมูลจาก Google Drive…</span>
                </div>
                <div className="space-y-1.5">
                  {Array.from({ length: 6 }, (_, i) => (
                    <div key={i} className="flex items-center gap-3 px-3 py-2.5 rounded-xl border border-slate-100 bg-slate-50/60 animate-pulse">
                      <div className="w-7 h-7 rounded-lg bg-slate-200/80 shrink-0" />
                      <div className="h-3.5 rounded-md bg-slate-200/80 flex-1" style={{ maxWidth: `${55 + (i % 3) * 14}%` }} />
                    </div>
                  ))}
                </div>
              </div>
            )}

            {(visibleFolders.length > 0 || visibleFiles.length > 0) && (
              <div className="divide-y divide-slate-100">
                {visibleFolders.map(f => {
                  const isPinned = pinnedItems.some(p => p.id === f.id);
                  return (
                    <div
                      key={f.id}
                      className={`w-full flex items-center gap-1 pr-2 transition-all duration-150 origin-center rounded-lg ${
                        pressedId === f.id
                          ? 'bg-teal-100/90 scale-[0.99]'
                          : 'hover:bg-teal-50/70'
                      }`}
                    >
                      <button
                        type="button"
                        className="flex-1 min-w-0 text-left px-3 py-2.5 flex items-center gap-3 active:scale-[0.995]"
                        onClick={() => handleFolderClick(f.id)}
                      >
                        <FolderIcon />
                        <span className="flex-1 text-sm font-medium text-slate-800 truncate">{f.name}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => togglePin(f)}
                        title={isPinned ? 'เลิกปักหมุดโฟลเดอร์นี้' : 'ปักหมุดโฟลเดอร์ที่ใช้บ่อย'}
                        aria-label={isPinned ? `เลิกปักหมุด ${f.name}` : `ปักหมุด ${f.name}`}
                        className={`w-8 h-8 rounded-lg grid place-items-center shrink-0 transition-colors ${
                          isPinned
                            ? 'text-amber-600 bg-amber-50 hover:bg-amber-100 border border-amber-200/80'
                            : 'text-slate-300 hover:text-amber-600 hover:bg-amber-50/70'
                        }`}
                      >
                        <PinIcon filled={isPinned} />
                      </button>
                      <ChevronRight />
                    </div>
                  );
                })}

                {visibleFiles.map(f => {
                  const uniqueRoles = [...new Set(f.roles)];
                  const checked = selectedBatch.some(x => x.id === f.id);
                  return (
                    <button
                      key={f.id}
                      type="button"
                      className={`w-full text-left px-3 py-2.5 flex items-center gap-3 transition-all duration-150 origin-center rounded-lg ${
                        checked
                          ? 'bg-teal-50/90 ring-1 ring-inset ring-teal-300'
                          : pressedId === f.id
                            ? 'bg-teal-100/90 scale-[0.99]'
                            : 'hover:bg-teal-50/70 active:bg-teal-100/80 active:scale-[0.99]'
                      }`}
                      onClick={() => (selectMode ? toggleBatchFile(f) : handleFileClick(f))}
                    >
                      {selectMode && (
                        <input
                          type="checkbox"
                          readOnly
                          checked={checked}
                          className="accent-teal-700 w-4 h-4 shrink-0 pointer-events-none"
                        />
                      )}
                      <PdfIcon />
                      <div className="flex-1 min-w-0">
                        <span className="block text-sm font-medium text-slate-800 truncate" title={f.name}>{f.name}</span>
                        <div className="flex flex-wrap gap-1 mt-0.5">
                          {(statusFilter === 'rejected' || f.status === 'rejected') ? (
                            <>
                              <span className="inline-flex items-center rounded-md bg-rose-50 border border-rose-200/80 px-1.5 py-0.5 text-[10px] font-medium text-rose-700">
                                ไม่อนุมัติ{f.rejection?.name ? ` (${f.rejection.name}${f.rejection.role ? ` · ${ROLES[f.rejection.role] || f.rejection.role}` : ''})` : ''}
                              </span>
                              {f.rejection?.reason && (
                                <span className="inline-flex items-center rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600 truncate max-w-[200px]" title={f.rejection.reason}>
                                  {f.rejection.reason}
                                </span>
                              )}
                            </>
                          ) : (statusFilter === 'completed' || f.status === 'completed') ? (
                            <span className="inline-flex items-center rounded-md bg-emerald-50 border border-emerald-200/80 px-1.5 py-0.5 text-[10px] font-medium text-emerald-800">
                              อนุมัติครบ
                            </span>
                          ) : (
                            <>
                              {(uniqueRoles as string[]).map(r => (
                                <span key={r} className="inline-flex items-center rounded-md bg-teal-50 border border-teal-200/70 px-1.5 py-0.5 text-[10px] font-medium text-teal-800">
                                  {ROLES[r]}เซ็นแล้ว
                                </span>
                              ))}
                              {!uniqueRoles.includes('HEAD') && (
                                <span className="inline-flex items-center rounded-md bg-amber-50 border border-amber-200/70 px-1.5 py-0.5 text-[10px] font-medium text-amber-800">
                                  รอหัวหน้า
                                </span>
                              )}
                              {!uniqueRoles.includes('PCQI') && (
                                <span className="inline-flex items-center rounded-md bg-sky-50 border border-sky-200/70 px-1.5 py-0.5 text-[10px] font-medium text-sky-800">
                                  รอ PCQI
                                </span>
                              )}
                            </>
                          )}
                        </div>
                      </div>
                      {!selectMode && <ChevronRight />}
                    </button>
                  );
                })}
              </div>
            )}

            {!loading && !visibleFolders.length && !visibleFiles.length && (
              <div className="p-8 text-center text-sm text-slate-400">ไม่มีโฟลเดอร์หรือเอกสารในหน้านี้</div>
            )}
          </div>

          {pages.length > 0 && (
            <div className="shrink-0 px-3 py-2 bg-slate-50/95 border-t border-slate-200/80 flex items-center justify-between gap-2 text-xs text-slate-600">
              <div className="flex items-center gap-1 overflow-x-auto thin-scroll">
                <button
                  className={ghostBtn + ' h-8 px-2.5 text-xs shrink-0 whitespace-nowrap'}
                  disabled={pageIdx === 0 || loadingMore}
                  onClick={() => { setPageIdx(i => Math.max(0, i - 1)); scrollTop(); }}
                >
                  ‹ ก่อนหน้า
                </button>
                {pageRanges.map((label, i) => (
                  <button
                    key={i}
                    className={`rounded-xl px-2.5 h-8 text-xs font-medium border shrink-0 whitespace-nowrap tabular-nums ${
                      i === pageIdx
                        ? 'bg-teal-700 text-white border-teal-700 shadow-sm'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                    onClick={() => { setPageIdx(i); scrollTop(); }}
                  >
                    {label}
                  </button>
                ))}
                <button
                  className={ghostBtn + ' h-8 px-2.5 text-xs shrink-0 whitespace-nowrap'}
                  disabled={!hasNext || loadingMore}
                  onClick={() => { goNextPage(); scrollTop(); }}
                >
                  {loadingMore ? 'กำลังโหลด…' : 'ถัดไป ›'}
                </button>
              </div>
              <span className="text-[11px] text-slate-500 shrink-0 whitespace-nowrap tabular-nums">
                หน้า {pageIdx + 1} · {visibleFolders.length + visibleFiles.length} รายการ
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
              tab === item.id ? 'text-teal-700' : 'text-slate-500'
            }`}
          >
            {item.icon}
            <span className="truncate max-w-full px-0.5">{item.label}</span>
            {item.badge > 0 && (
              <span className={`absolute top-1 right-2.5 min-w-[16px] h-4 px-1 rounded-full text-white text-[9px] font-bold grid place-items-center tabular-nums ${
                item.badgeTone === 'amber' ? 'bg-amber-600' : 'bg-teal-700'
              }`}>
                {fmtNum(item.badge)}
              </span>
            )}
          </button>
        ))}
      </nav>
      </div>

      {filterOpen && (
        <div className="fixed inset-0 z-30 bg-slate-900/40 backdrop-blur-sm flex items-end sm:items-center justify-center p-3" onClick={() => setFilterOpen(false)}>
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl p-4 space-y-3 w-full max-w-sm" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-sm text-slate-900">ตัวกรองและการเรียงลำดับ</h2>
              <button className="text-slate-400 hover:text-slate-700 text-lg leading-none px-1" onClick={() => setFilterOpen(false)} aria-label="ปิด">×</button>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <label className="block col-span-2 text-xs text-slate-600 space-y-1">
                <span>เรียงลำดับ</span>
                <select className={fieldCls + ' h-9'} value={sortBy} onChange={e => { setPageIdx(0); setSortBy(e.target.value); }}>
                  <option value="name_asc">ชื่อ A–Z</option>
                  <option value="name_desc">ชื่อ Z–A</option>
                  <option value="date_desc">ล่าสุดก่อน</option>
                  <option value="date_asc">เก่าสุดก่อน</option>
                </select>
              </label>
              <label className="block text-xs text-slate-600 space-y-1">
                <span>ปี</span>
                <select className={fieldCls + ' h-9'} value={filterYear} onChange={e => { setPageIdx(0); setFilterYear(e.target.value); }}>
                  <option value="">ทุกปี</option>
                  {availableYears.map(y => <option key={y} value={y}>{Number(y) + 543}</option>)}
                </select>
              </label>
              <label className="block text-xs text-slate-600 space-y-1">
                <span>เดือน</span>
                <select className={fieldCls + ' h-9'} value={filterMonth} onChange={e => { setPageIdx(0); setFilterMonth(e.target.value); }}>
                  <option value="">ทุกเดือน</option>
                  {MONTHS.map(([m, label]) => <option key={m} value={m}>{label}</option>)}
                </select>
              </label>
            </div>
            <div className="space-y-1.5">
              <span className="block text-xs text-slate-600">สถานะเอกสาร</span>
              <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="สถานะเอกสาร">
                {STATUS_OPTIONS.map(opt => {
                  const active = statusFilter === opt.id;
                  const count = statusCounts && opt.id in statusCounts ? statusCounts[opt.id] : null;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => changeStatus(opt.id)}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 h-8 text-xs font-medium transition-colors ${
                        active ? opt.active : opt.idle
                      }`}
                    >
                      <span>{opt.label}</span>
                      {count !== null && (
                        <span className={`px-1.5 rounded-md text-[10px] font-bold tabular-nums leading-[18px] ${
                          active ? 'bg-white/25 text-white' : 'bg-slate-100 text-slate-600'
                        }`}>
                          {fmtNum(count)}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="flex gap-2 justify-between pt-1">
              <button className={ghostBtn + ' h-9'} onClick={() => { setPageIdx(0); setQuery(''); setFilterYear(''); setFilterMonth(''); setSortBy('name_asc'); changeStatus(defaultStatus); }}>
                ล้างทั้งหมด
              </button>
              <button className={primaryBtn + ' h-9'} onClick={() => setFilterOpen(false)}>
                ตกลง
              </button>
            </div>
          </div>
        </div>
      )}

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
