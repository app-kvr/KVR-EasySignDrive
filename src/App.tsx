import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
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
  <svg className="w-4 h-4 shrink-0 text-amber-500" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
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

const FileStatusChips = ({
  isRejected,
  isCompleted,
  hasHead,
  hasPcqi,
  userRole,
}: {
  isRejected: boolean;
  isCompleted: boolean;
  hasHead: boolean;
  hasPcqi: boolean;
  userRole?: string;
}) => {
  const CheckIco = () => (
    <svg className="w-2.5 h-2.5 shrink-0" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
      <path fillRule="evenodd" d="M16.704 4.153a.75.75 0 0 1 .143 1.052l-8 10.5a.75.75 0 0 1-1.127.075l-4.5-4.5a.75.75 0 0 1 1.06-1.06l3.894 3.893 7.48-9.817a.75.75 0 0 1 1.05-.143Z" clipRule="evenodd" />
    </svg>
  );
  const ClockIco = () => (
    <svg className="w-2.5 h-2.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 7.5v4.5l3 1.8" />
    </svg>
  );
  const CrossIco = () => (
    <svg className="w-2.5 h-2.5 shrink-0" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
      <path d="M6.28 5.22a.75.75 0 0 0-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 1 0 1.06 1.06L10 11.06l3.72 3.72a.75.75 0 1 0 1.06-1.06L11.06 10l3.72-3.72a.75.75 0 0 0-1.06-1.06L10 8.94 6.28 5.22Z" />
    </svg>
  );

  if (isRejected) {
    return (
      <span
        title="ไม่อนุมัติ"
        className="inline-flex items-center gap-1 rounded-md border border-rose-200/85 bg-rose-50 text-rose-700 px-1.5 h-[18px] text-[9px] sm:text-[9.5px] font-semibold whitespace-nowrap"
      >
        <CrossIco />
        <span>ไม่อนุมัติ</span>
      </span>
    );
  }

  if (isCompleted) {
    return (
      <span
        title="อนุมัติครบทั้ง 2 ฝ่ายแล้ว"
        className="inline-flex items-center gap-1 rounded-md border border-emerald-200/85 bg-emerald-50 text-emerald-700 px-1.5 h-[18px] text-[9px] sm:text-[9.5px] font-semibold whitespace-nowrap"
      >
        <CheckIco />
        <span>อนุมัติครบ</span>
      </span>
    );
  }

  const headMine = !hasHead && userRole === 'HEAD';
  const pcqiMine = !hasPcqi && userRole === 'PCQI';

  return (
    <span className="inline-flex items-center gap-1 shrink-0">
      <span
        title={hasHead ? 'หัวหน้าแผนกเซ็นแล้ว' : 'รอหัวหน้าแผนกเซ็น'}
        className={`inline-flex items-center gap-0.5 rounded-[5px] border px-1 sm:px-1.5 h-[18px] text-[9px] sm:text-[9.5px] whitespace-nowrap transition-colors ${
          hasHead
            ? 'bg-emerald-50 border-emerald-200/85 text-emerald-700 font-medium'
            : headMine
              ? 'bg-amber-100/90 border-amber-300 text-amber-900 font-semibold'
              : 'bg-amber-50/90 border-amber-200/80 text-amber-800 font-medium'
        }`}
      >
        {hasHead ? <CheckIco /> : <ClockIco />}
        <span>หัวหน้า</span>
      </span>
      <span
        title={hasPcqi ? 'PCQI เซ็นแล้ว' : 'รอ PCQI เซ็น'}
        className={`inline-flex items-center gap-0.5 rounded-[5px] border px-1 sm:px-1.5 h-[18px] text-[9px] sm:text-[9.5px] whitespace-nowrap transition-colors ${
          hasPcqi
            ? 'bg-emerald-50 border-emerald-200/85 text-emerald-700 font-medium'
            : pcqiMine
              ? 'bg-sky-100/90 border-sky-300 text-sky-900 font-semibold'
              : 'bg-sky-50/90 border-sky-200/80 text-sky-800 font-medium'
        }`}
      >
        {hasPcqi ? <CheckIco /> : <ClockIco />}
        <span>PCQI</span>
      </span>
    </span>
  );
};

const SelectBox = ({ checked = false, indeterminate = false, className = '' }: { checked?: boolean; indeterminate?: boolean; className?: string }) => (
  <span
    className={`w-[18px] h-[18px] rounded-[5px] border-[1.75px] grid place-items-center shrink-0 transition-all ${
      checked
        ? 'bg-blue-900 border-blue-900 text-white shadow-xs'
        : indeterminate
          ? 'bg-blue-100 border-blue-900 text-blue-900'
          : 'bg-white border-slate-400 shadow-2xs group-hover:border-blue-700 group-hover:bg-blue-50/70'
    } ${className}`}
    aria-hidden="true"
  >
    {checked ? (
      <svg className="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M5 13l4 4L19 7" />
      </svg>
    ) : indeterminate ? (
      <svg className="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round">
        <path d="M6 12h12" />
      </svg>
    ) : null}
  </span>
);

const CheckSquareSolidIcon = ({ className = 'w-3.5 h-3.5' }: { className?: string }) => (
  <svg className={`${className} shrink-0`} viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
    <path fillRule="evenodd" d="M4.5 2A2.5 2.5 0 0 0 2 4.5v11A2.5 2.5 0 0 0 4.5 18h11a2.5 2.5 0 0 0 2.5-2.5v-11A2.5 2.5 0 0 0 15.5 2h-11Zm10.28 5.22a.75.75 0 0 0-1.06 0L8.75 12.19 6.28 9.72a.75.75 0 0 0-1.06 1.06l3 3a.75.75 0 0 0 1.06 0l5.5-5.5a.75.75 0 0 0 0-1.06Z" clipRule="evenodd" />
  </svg>
);

const LockIcon = ({ className = 'w-3.5 h-3.5' }: { className?: string }) => (
  <svg className={`${className} shrink-0`} viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
    <path fillRule="evenodd" d="M10 1a4.5 4.5 0 0 0-4.5 4.5V9H5a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6a2 2 0 0 0-2-2h-.5V5.5A4.5 4.5 0 0 0 10 1Zm3 8V5.5a3 3 0 1 0-6 0V9h6Z" clipRule="evenodd" />
  </svg>
);

const EyeOffIcon = ({ className = 'w-3.5 h-3.5' }: { className?: string }) => (
  <svg className={`${className} shrink-0`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49" />
    <path d="M14.084 14.158a3 3 0 0 1-4.242-4.242" />
    <path d="M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143" />
    <path d="m2 2 20 20" />
  </svg>
);

const EyeIcon = ({ className = 'w-3.5 h-3.5' }: { className?: string }) => (
  <svg className={`${className} shrink-0`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0" />
    <circle cx="12" cy="12" r="3" />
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

function formatRecentTime(iso?: string) {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '-';
  const bkkParts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Bangkok', year: 'numeric', month: '2-digit', day: '2-digit'
  }).formatToParts(d);
  const dateStr = `${bkkParts.find(p => p.type === 'year')?.value}-${bkkParts.find(p => p.type === 'month')?.value}-${bkkParts.find(p => p.type === 'day')?.value}`;
  const timeStr = d.toLocaleTimeString('th-TH', { timeZone: 'Asia/Bangkok', hour: '2-digit', minute: '2-digit' });
  if (dateStr === todayBangkok()) return `วันนี้ ${timeStr}`;
  const dayMonth = d.toLocaleDateString('th-TH', { timeZone: 'Asia/Bangkok', day: 'numeric', month: 'short' });
  return `${dayMonth} ${timeStr}`;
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

function parseUserSigList(raw): [string, string, string] {
  const empty: [string, string, string] = ['', '', ''];
  if (!raw) return empty;
  const s = String(raw);
  if (s.startsWith('[')) {
    try {
      const arr = JSON.parse(s);
      if (Array.isArray(arr)) {
        return [0, 1, 2].map(i => (typeof arr[i] === 'string' && arr[i].startsWith('data:image/') ? arr[i] : '')) as [string, string, string];
      }
    } catch { return empty; }
  }
  return s.startsWith('data:image/') ? [s, '', ''] : empty;
}

function countUserSigs(list: string[]): number {
  return list.filter(Boolean).length;
}

function getPrimarySigIdx(u: any, list: string[]): number {
  const idx = Number(u?.sig_opts?.primarySigIdx);
  if (Number.isInteger(idx) && idx >= 0 && idx < 3 && list[idx]) return idx;
  const first = list.findIndex(Boolean);
  return first >= 0 ? first : 0;
}

export default function Page() {
  const [user, setUser] = useState(null);
  const [tab, setTab] = useState('home'); // 'home' | 'docs' | 'profile'
  const [dash, setDash] = useState(null);
  const [dashLoading, setDashLoading] = useState(false);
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
  const [pullingPending, setPullingPending] = useState(false);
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
  const [profilePadSlot, setProfilePadSlot] = useState<number | null>(null);
  const [deleteProfileSigIdx, setDeleteProfileSigIdx] = useState(null);
  const [pinnedItems, setPinnedItems] = useState([]);
  const pinScrollRef = useRef<HTMLDivElement | null>(null);
  const [pinManage, setPinManage] = useState(false);
  const [pinQuery, setPinQuery] = useState('');
  const [pinClearConfirm, setPinClearConfirm] = useState(false);
  const [pinEditMode, setPinEditMode] = useState(false);
  const [pinSelectedIds, setPinSelectedIds] = useState<string[]>([]);
  const [pinBatchConfirm, setPinBatchConfirm] = useState(false);
  const [unpinTarget, setUnpinTarget] = useState(null);
  const [lockedFolder, setLockedFolder] = useState<{ id: string; name: string; path: string } | null>(null);
  const [hiddenFolders, setHiddenFolders] = useState<Array<{ id: string; name: string; path: string }>>([]);
  const [readOnlyFolders, setReadOnlyFolders] = useState<Array<{ id: string; name: string; path: string }>>([]);
  const [folderPrefsSaving, setFolderPrefsSaving] = useState(false);
  const [folderPrefsMsg, setFolderPrefsMsg] = useState('');
  const [folderSectionOpen, setFolderSectionOpen] = useState(false);
  const [adminToken, setAdminToken] = useState('');
  const [adminConfigured, setAdminConfigured] = useState(true);
  const [adminModalOpen, setAdminModalOpen] = useState(false);
  const [adminPasscodeInput, setAdminPasscodeInput] = useState('');
  const [adminPasscodeConfirm, setAdminPasscodeConfirm] = useState('');
  const [adminModalError, setAdminModalError] = useState('');
  const [adminBusy, setAdminBusy] = useState(false);
  const adminAfterVerifyRef = useRef<((token: string) => void) | null>(null);
  const prefsSigRef = useRef('');
  const prefsLockIdRef = useRef('');
  const [prefsVersion, setPrefsVersion] = useState(0);
  const [folderPickerOpen, setFolderPickerOpen] = useState(false);
  const [folderPickerBreadcrumbs, setFolderPickerBreadcrumbs] = useState<Array<{ id: string; name: string }>>([]);
  const [folderPickerFolders, setFolderPickerFolders] = useState<Array<{ id: string; name: string }>>([]);
  const [folderPickerLoading, setFolderPickerLoading] = useState(false);
  const [folderPickerQuery, setFolderPickerQuery] = useState('');
  const [folderPickerError, setFolderPickerError] = useState('');
  const [folderPickerClearConfirm, setFolderPickerClearConfirm] = useState(false);
  const openPinManager = () => {
    setPinQuery('');
    setPinClearConfirm(false);
    setPinEditMode(false);
    setPinSelectedIds([]);
    setPinBatchConfirm(false);
    setPinManage(true);
  };
  const closePinManager = () => {
    setPinManage(false);
    setPinQuery('');
    setPinClearConfirm(false);
    setPinEditMode(false);
    setPinSelectedIds([]);
    setPinBatchConfirm(false);
  };
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const cacheRef = useRef(new Map());
  const reqIdRef = useRef(0);
  const listRef = useRef(null);

  const scrollTop = () => {
    if (listRef.current) listRef.current.scrollTop = 0;
  };

  useEffect(() => {
    const el = pinScrollRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (el.scrollWidth <= el.clientWidth) return;
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
      e.preventDefault();
      el.scrollLeft += e.deltaY;
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [tab, pinnedItems.length, user?.username]);

  useEffect(() => {
    const u = sessionStorage.getItem('user');
    if (u) {
      const parsed = JSON.parse(u);
      setUser(parsed);
      try {
        const list = parseUserSigList(parsed?.sig_image);
        if (countUserSigs(list) > 0) {
          const pIdx = getPrimarySigIdx(parsed, list);
          const primaryUrl = list[pIdx] || list.find(Boolean) || '';
          localStorage.setItem(userKey('sigList', parsed.username), JSON.stringify(list));
          localStorage.setItem(userKey('sig', parsed.username), primaryUrl);
          sessionStorage.setItem(userKey('sig', parsed.username), primaryUrl);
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

  const applyGlobalFolderPrefs = (rawLock: any, rawHidden: any, rawReadOnly: any = []) => {
    const cleanLock = rawLock && rawLock.id && rawLock.name
      ? { id: String(rawLock.id), name: String(rawLock.name), path: String(rawLock.path || rawLock.name) }
      : null;
    const cleanHidden = (Array.isArray(rawHidden) ? rawHidden : [])
      .filter((it: any) => it && it.id && it.name)
      .map((it: any) => ({ id: String(it.id), name: String(it.name), path: String(it.path || it.name) }))
      .slice(0, 50);
    const hiddenIdSet = new Set(cleanHidden.map(h => h.id));
    const hiddenPathSet = new Set(cleanHidden.map(h => normFolderPath(h.path)).filter(Boolean));
    const cleanReadOnly = (Array.isArray(rawReadOnly) ? rawReadOnly : [])
      .filter((it: any) => it && it.id && it.name)
      .map((it: any) => ({ id: String(it.id), name: String(it.name), path: String(it.path || it.name) }))
      .filter((it: any) => !hiddenIdSet.has(it.id) && !hiddenPathSet.has(normFolderPath(it.path)))
      .slice(0, 50);
    const sig = JSON.stringify({ cleanLock, cleanHidden, cleanReadOnly });
    const nextLockId = cleanLock?.id || '';
    if (prefsSigRef.current && prefsSigRef.current !== sig) {
      cacheRef.current.clear();
      setDailyData({ dates: [], selectedDate: '', items: [] });
      if (prefsLockIdRef.current !== nextLockId) {
        setBreadcrumbs([]);
        setPages([]);
        setPageIdx(0);
        setFolderId(nextLockId);
      } else {
        setPrefsVersion(v => v + 1);
      }
    }
    prefsSigRef.current = sig;
    prefsLockIdRef.current = nextLockId;
    setLockedFolder(cleanLock);
    setHiddenFolders(cleanHidden);
    setReadOnlyFolders(cleanReadOnly);
  };

  const refreshFolderPrefs = async (u = user) => {
    if (!u) return;
    try {
      const r = await fetch('/api/folder-prefs', {
        headers: { 'x-username': u.username, 'x-passcode': u.password }
      });
      if (r.status === 401) { logout(); return; }
      if (!r.ok) return;
      const d = await r.json().catch(() => ({}));
      applyGlobalFolderPrefs(d.lockedFolder, d.hiddenFolders, d.readOnlyFolders);
      if (typeof d.adminConfigured === 'boolean') setAdminConfigured(d.adminConfigured);
    } catch {}
  };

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
    if (user?.folderPrefs) {
      applyGlobalFolderPrefs(
        user.folderPrefs.lockedFolder,
        user.folderPrefs.hiddenFolders,
        user.folderPrefs.readOnlyFolders
      );
    }
    if (typeof user?.adminConfigured === 'boolean') {
      setAdminConfigured(user.adminConfigured);
    }
    refreshFolderPrefs(user);
  }, [user?.username]);

  const normFolderPath = (p?: string | null) =>
    String(p || '')
      .split('/')
      .map(s => s.trim())
      .filter(Boolean)
      .join(' / ');

  const isPathHiddenByRules = (folderIdToCheck: string, pathToCheck: string) =>
    hiddenFolders.some(h => {
      if (h.id === folderIdToCheck) return true;
      const hp = normFolderPath(h.path);
      const tp = normFolderPath(pathToCheck);
      return !!(hp && tp && (tp === hp || tp.startsWith(`${hp} / `)));
    });

  const isPathReadOnlyByRules = (folderIdToCheck: string, pathToCheck: string) =>
    readOnlyFolders.some(r => {
      if (r.id === folderIdToCheck) return true;
      const rp = normFolderPath(r.path);
      const tp = normFolderPath(pathToCheck);
      return !!(rp && tp && (tp === rp || tp.startsWith(`${rp} / `)));
    });

  const visiblePinnedItems = useMemo(
    () =>
      pinnedItems.filter(p => {
        const fullPath = normFolderPath([p.path, p.name].filter(Boolean).join('/'));
        return !isPathHiddenByRules(p.id, fullPath);
      }),
    [pinnedItems, hiddenFolders]
  );

  const openAdminModal = (onVerified?: (token: string) => void, initialError = '') => {
    adminAfterVerifyRef.current = onVerified || null;
    setAdminPasscodeInput('');
    setAdminPasscodeConfirm('');
    setAdminModalError(initialError);
    setAdminModalOpen(true);
    refreshFolderPrefs();
  };

  const closeAdminModal = () => {
    setAdminModalOpen(false);
    setAdminPasscodeInput('');
    setAdminPasscodeConfirm('');
    setAdminModalError('');
    adminAfterVerifyRef.current = null;
  };

  const requireAdminThen = (action: (token: string) => void) => {
    if (adminToken) {
      action(adminToken);
      return;
    }
    openAdminModal(action);
  };

  const lockAdminSession = () => {
    setAdminToken('');
    setFolderSectionOpen(false);
    setFolderPickerOpen(false);
    setFolderPickerClearConfirm(false);
    setFolderPrefsMsg('ล็อกสิทธิ์แอดมินแล้ว');
    setTimeout(() => setFolderPrefsMsg(''), 2200);
  };

  const submitAdminPasscode = async (e: any) => {
    e.preventDefault();
    if (!user || adminBusy) return;
    const passcode = adminPasscodeInput.trim();
    if (!adminConfigured) {
      if (passcode.length < 4 || passcode.length > 64) {
        setAdminModalError('รหัสผ่านต้องมีความยาว 4–64 ตัวอักษร');
        return;
      }
      if (passcode !== adminPasscodeConfirm.trim()) {
        setAdminModalError('รหัสผ่านทั้งสองช่องไม่ตรงกัน');
        return;
      }
    } else if (!passcode) {
      setAdminModalError('กรุณากรอกรหัสผ่าน');
      return;
    }
    setAdminBusy(true);
    setAdminModalError('');
    try {
      const endpoint = adminConfigured ? '/api/admin/verify' : '/api/admin/setup';
      const r = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'x-username': user.username,
          'x-passcode': user.password,
          'content-type': 'application/json'
        },
        body: JSON.stringify({ passcode })
      });
      const d = await r.json().catch(() => ({}));
      if (r.status === 401 && d.error === 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง') {
        logout();
        return;
      }
      if (!r.ok) {
        if (d.needsSetup) setAdminConfigured(false);
        if (r.status === 409) setAdminConfigured(true);
        setAdminModalError(d.error || 'รหัสผ่านไม่ถูกต้อง');
        return;
      }
      const token = String(d.adminToken || '');
      if (!token) {
        setAdminModalError('ยืนยันรหัสผ่านไม่สำเร็จ');
        return;
      }
      setAdminToken(token);
      setAdminConfigured(true);
      setAdminModalOpen(false);
      setAdminPasscodeInput('');
      setAdminPasscodeConfirm('');
      setAdminModalError('');
      const cb = adminAfterVerifyRef.current;
      adminAfterVerifyRef.current = null;
      if (cb) cb(token);
    } catch {
      setAdminModalError('เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ กรุณาลองใหม่');
    } finally {
      setAdminBusy(false);
    }
  };

  const persistFolderPrefs = async (
    nextLocked: { id: string; name: string; path: string } | null,
    nextHidden: Array<{ id: string; name: string; path: string }>,
    nextReadOnly: Array<{ id: string; name: string; path: string }>,
    feedbackText?: string,
    overrideToken?: string
  ) => {
    const token = overrideToken || adminToken;
    if (!user || folderPrefsSaving) return;
    if (!token) {
      openAdminModal(t => persistFolderPrefs(nextLocked, nextHidden, nextReadOnly, feedbackText, t));
      return;
    }
    const cleanedHidden = nextHidden
      .filter(h => !nextLocked || (h.id !== nextLocked.id && normFolderPath(h.path) !== normFolderPath(nextLocked.path)))
      .slice(0, 50);
    const hiddenIdSet = new Set(cleanedHidden.map(h => h.id));
    const hiddenPathSet = new Set(cleanedHidden.map(h => normFolderPath(h.path)).filter(Boolean));
    const cleanedReadOnly = nextReadOnly
      .filter(r => !hiddenIdSet.has(r.id) && !hiddenPathSet.has(normFolderPath(r.path)))
      .slice(0, 50);
    setFolderPrefsSaving(true);
    setFolderPrefsMsg('');
    try {
      const r = await fetch('/api/admin/folder-prefs', {
        method: 'PUT',
        headers: {
          'x-username': user.username,
          'x-passcode': user.password,
          'x-admin-token': token,
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          lockedFolder: nextLocked,
          hiddenFolders: cleanedHidden,
          readOnlyFolders: cleanedReadOnly
        })
      });
      const d = await r.json().catch(() => ({}));
      if (r.status === 401) {
        logout();
        return;
      }
      if (r.status === 403 || d.adminAuthRequired) {
        setAdminToken('');
        setFolderPickerOpen(false);
        openAdminModal(
          t => persistFolderPrefs(nextLocked, nextHidden, nextReadOnly, feedbackText, t),
          d.error || 'สิทธิ์แอดมินหมดอายุ กรุณาใส่รหัสผ่านแอดมินใหม่'
        );
        return;
      }
      if (!r.ok) {
        setFolderPrefsMsg(d.error || 'บันทึกการตั้งค่าโฟลเดอร์ไม่สำเร็จ');
        return;
      }
      const savedLock = d?.lockedFolder || null;
      const savedHidden = Array.isArray(d?.hiddenFolders) ? d.hiddenFolders : cleanedHidden;
      const savedReadOnly = Array.isArray(d?.readOnlyFolders) ? d.readOnlyFolders : cleanedReadOnly;
      applyGlobalFolderPrefs(savedLock, savedHidden, savedReadOnly);
      cacheRef.current.clear();
      setFolderId(savedLock?.id || '');
      setBreadcrumbs([]);
      setPages([]);
      setPageIdx(0);
      setDailyData({ dates: [], selectedDate: '', items: [] });
      if (feedbackText) {
        setFolderPrefsMsg(feedbackText);
        setTimeout(() => setFolderPrefsMsg(''), 2500);
      }
    } catch {
      setFolderPrefsMsg('บันทึกการตั้งค่าโฟลเดอร์ไม่สำเร็จ');
    } finally {
      setFolderPrefsSaving(false);
    }
  };

  const loadFolderPicker = async (targetFolderId = '', overrideToken?: string) => {
    const token = overrideToken || adminToken;
    if (!user || !token) return;
    setFolderPickerLoading(true);
    setFolderPickerError('');
    setFolderPickerQuery('');
    try {
      const qs = new URLSearchParams({ includeHidden: '1', pageSize: '100', status: 'all', sort: 'name_asc' });
      if (targetFolderId) qs.set('folderId', targetFolderId);
      const r = await fetch(`/api/files?${qs.toString()}`, {
        headers: {
          'x-username': user.username,
          'x-passcode': user.password,
          'x-admin-token': token
        }
      });
      const d = await r.json().catch(() => ({}));
      if (r.status === 401) {
        logout();
        return;
      }
      if (r.status === 403 || d.adminAuthRequired) {
        setAdminToken('');
        setFolderPickerOpen(false);
        openAdminModal(t => {
          setFolderPickerOpen(true);
          setFolderPickerClearConfirm(false);
          loadFolderPicker(targetFolderId, t);
        }, d.error || 'สิทธิ์แอดมินหมดอายุ กรุณาใส่รหัสผ่านแอดมินใหม่');
        return;
      }
      if (!r.ok) {
        setFolderPickerError(d.error || 'โหลดรายชื่อโฟลเดอร์ไม่สำเร็จ');
        return;
      }
      setFolderPickerBreadcrumbs(Array.isArray(d.breadcrumbs) ? d.breadcrumbs : []);
      setFolderPickerFolders(Array.isArray(d.folders) ? d.folders : []);
    } catch {
      setFolderPickerError('โหลดรายชื่อโฟลเดอร์ไม่สำเร็จ');
    } finally {
      setFolderPickerLoading(false);
    }
  };

  const openFolderPicker = () => {
    requireAdminThen(token => {
      setFolderPickerOpen(true);
      setFolderPickerClearConfirm(false);
      loadFolderPicker('', token);
    });
  };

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

  const executeUnpin = item => {
    persistPins(pinnedItems.filter(p => p.id !== item.id));
    setMsg(`เลิกปักหมุดโฟลเดอร์ "${item.name}" แล้ว`);
    setTimeout(() => setMsg(''), 1800);
  };

  const togglePin = item => {
    const exists = pinnedItems.some(p => p.id === item.id);
    if (exists) {
      setUnpinTarget({ id: item.id, name: item.name });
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
    setLockedFolder(null);
    setHiddenFolders([]);
    prefsSigRef.current = '';
    setFolderPrefsMsg('');
    setFolderPickerOpen(false);
    setAdminToken('');
    setAdminModalOpen(false);
    setAdminPasscodeInput('');
    setAdminPasscodeConfirm('');
    setAdminModalError('');
    adminAfterVerifyRef.current = null;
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

  const persistProfileSigs = async (nextList, nextPrimaryIdx?: number) => {
    const cleaned = [0, 1, 2].map(i => (typeof nextList[i] === 'string' && nextList[i].startsWith('data:image/') ? nextList[i] : ''));
    const hasAny = cleaned.some(Boolean);
    const serialized = hasAny ? JSON.stringify(cleaned) : '';
    const resolvedPrimaryIdx = hasAny
      ? (typeof nextPrimaryIdx === 'number' && nextPrimaryIdx >= 0 && nextPrimaryIdx < 3 && cleaned[nextPrimaryIdx]
          ? nextPrimaryIdx
          : getPrimarySigIdx(user, cleaned))
      : 0;
    const primaryUrl = cleaned[resolvedPrimaryIdx] || cleaned.find(Boolean) || '';
    try {
      if (hasAny) {
        localStorage.setItem(userKey('sigList', user?.username), serialized);
        localStorage.setItem(userKey('sig', user?.username), primaryUrl);
        sessionStorage.setItem(userKey('sig', user?.username), primaryUrl);
      } else {
        localStorage.removeItem(userKey('sigList', user?.username));
        localStorage.removeItem(userKey('sig', user?.username));
        sessionStorage.removeItem(userKey('sig', user?.username));
      }
    } catch {}
    updateUser({
      sig_image: serialized,
      sig_opts: { ...(user?.sig_opts || {}), primarySigIdx: resolvedPrimaryIdx }
    });
    try {
      const r = await fetch('/api/user/profile', {
        method: 'PATCH',
        headers: {
          'x-username': user.username,
          'x-passcode': user.password,
          ...(user.session ? { 'x-session': user.session } : {}),
          'content-type': 'application/json'
        },
        body: JSON.stringify({ sigImage: serialized, primarySigIdx: resolvedPrimaryIdx })
      });
      const d = await r.json().catch(() => ({}));
      if (r.status === 401) { logout(); return setMsg('ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง'); }
      if (!r.ok) {
        setProfileMsg(d.error || 'บันทึกลายเซ็นไม่สำเร็จ');
        return;
      }
      const patch: Record<string, any> = {};
      if (typeof d.sig_image === 'string') patch.sig_image = d.sig_image;
      if (d.sig_opts && typeof d.sig_opts === 'object') patch.sig_opts = d.sig_opts;
      if (Object.keys(patch).length) updateUser(patch);
      setProfileMsg(hasAny ? 'บันทึกลายเซ็นแล้ว' : 'ลบลายเซ็นแล้ว');
      setTimeout(() => setProfileMsg(''), 2000);
    } catch {
      setProfileMsg('บันทึกลายเซ็นไม่สำเร็จ');
    }
  };

  const handleAddProfileSig = dataUrl => {
    const current = parseUserSigList(user?.sig_image);
    const existingIdx = current.indexOf(dataUrl);
    const targetIdx =
      profilePadSlot !== null && profilePadSlot >= 0 && profilePadSlot < 3 && !current[profilePadSlot]
        ? profilePadSlot
        : existingIdx >= 0
          ? existingIdx
          : current.findIndex(x => !x);
    setProfilePadOpen(false);
    setProfilePadSlot(null);
    if (targetIdx < 0) {
      setProfileMsg('ลายเซ็นเต็มแล้ว (3/3) กรุณาลบของเดิมก่อน');
      setTimeout(() => setProfileMsg(''), 2500);
      return;
    }
    const hadNone = countUserSigs(current) === 0;
    const nextList = [...current];
    nextList[targetIdx] = dataUrl;
    const nextPrimary = hadNone ? targetIdx : getPrimarySigIdx(user, nextList);
    persistProfileSigs(nextList, nextPrimary);
  };

  const handleDeleteProfileSig = idx => {
    const current = parseUserSigList(user?.sig_image);
    const curPrimary = getPrimarySigIdx(user, current);
    const nextList = [...current];
    nextList[idx] = '';
    const firstValid = nextList.findIndex(Boolean);
    const nextPrimary = firstValid < 0
      ? 0
      : idx === curPrimary
        ? firstValid
        : curPrimary;
    setDeleteProfileSigIdx(null);
    persistProfileSigs(nextList, nextPrimary);
  };

  const handleSetPrimaryProfileSig = async idx => {
    const current = parseUserSigList(user?.sig_image);
    if (!current[idx] || idx === getPrimarySigIdx(user, current)) return;
    try {
      localStorage.setItem(userKey('sig', user?.username), current[idx]);
      sessionStorage.setItem(userKey('sig', user?.username), current[idx]);
    } catch {}
    updateUser({
      sig_opts: { ...(user?.sig_opts || {}), primarySigIdx: idx }
    });
    try {
      const r = await fetch('/api/user/profile', {
        method: 'PATCH',
        headers: {
          'x-username': user.username,
          'x-passcode': user.password,
          ...(user.session ? { 'x-session': user.session } : {}),
          'content-type': 'application/json'
        },
        body: JSON.stringify({ primarySigIdx: idx })
      });
      const d = await r.json().catch(() => ({}));
      if (r.status === 401) { logout(); return setMsg('ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง'); }
      if (!r.ok) {
        setProfileMsg(d.error || 'ตั้งเป็นลายเซ็นหลักไม่สำเร็จ');
        return;
      }
      if (d.sig_opts && typeof d.sig_opts === 'object') {
        updateUser({ sig_opts: d.sig_opts });
      }
      setProfileMsg(`ตั้งลายเซ็น #${idx + 1} เป็นหลักแล้ว`);
      setTimeout(() => setProfileMsg(''), 2000);
    } catch {
      setProfileMsg('ตั้งเป็นลายเซ็นหลักไม่สำเร็จ');
    }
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
      if (data.hiddenByAdmin) {
        setMsg('โฟลเดอร์นี้ถูกแอดมินซ่อนไว้');
        setTimeout(() => setMsg(''), 2500);
        setFolderId(data.currentId || '');
      }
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
      if (!data.hiddenByAdmin) setMsg('');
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
      refreshFolderPrefs();
      load(folderId, true, sortBy, filterYear, filterMonth, statusFilter);
      loadDashboard(true);
    }, 60000);
    return () => clearInterval(t);
  }, [user, folderId, sortBy, filterYear, filterMonth, statusFilter, prefsVersion]);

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
        if (countUserSigs(list) > 0) {
          const pIdx = getPrimarySigIdx(u, list);
          const primaryUrl = list[pIdx] || list.find(Boolean) || '';
          localStorage.setItem(userKey('sigList', u.username), JSON.stringify(list));
          localStorage.setItem(userKey('sig', u.username), primaryUrl);
          sessionStorage.setItem(userKey('sig', u.username), primaryUrl);
        } else {
          localStorage.removeItem(userKey('sigList', u.username));
          localStorage.removeItem(userKey('sig', u.username));
          sessionStorage.removeItem(userKey('sig', u.username));
        }
      } catch {}
      if (d?.folderPrefs) {
        applyGlobalFolderPrefs(
          d.folderPrefs.lockedFolder,
          d.folderPrefs.hiddenFolders,
          d.folderPrefs.readOnlyFolders
        );
      }
      if (typeof d?.adminConfigured === 'boolean') {
        setAdminConfigured(d.adminConfigured);
      }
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
    if (f?.readOnly) {
      setMsg('โฟลเดอร์นี้ตั้งค่าเป็นอ่านอย่างเดียว (ไม่ต้องเซ็น)');
      setTimeout(() => setMsg(''), 2400);
      return;
    }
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
    const picks = list.filter(f => !f?.readOnly).slice(0, count);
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
      if (f?.readOnly) return false;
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
  const pullPendingDocs = async () => {
    if (pullingPending || !user) return { ok: false, added: 0, total: 0, message: '' };
    setPullingPending(true);
    const reqHeaders = {
      'x-username': user.username,
      'x-passcode': user.password,
      ...(user.session ? { 'x-session': user.session } : {})
    };
    const roleStatus = user.role === 'HEAD' ? 'wait_head' : user.role === 'PCQI' ? 'wait_pcqi' : 'all';

    const pullViaFilesApi = async (): Promise<any[]> => {
      const queue: string[] = [''];
      const visited = new Set<string>();
      const found: any[] = [];
      const seenFileIds = new Set<string>();
      let safety = 0;

      while (queue.length > 0 && found.length < MAX_BATCH && safety < 60) {
        const curFolder = queue.shift()!;
        const key = curFolder || '__root__';
        if (visited.has(key)) continue;
        visited.add(key);

        let token: string | null = null;
        do {
          safety++;
          if (safety > 60) break;
          const qs = new URLSearchParams({
            status: roleStatus,
            sort: 'name_asc',
            pageSize: '100'
          });
          if (curFolder) qs.set('folderId', curFolder);
          if (token) qs.set('pageToken', token);

          const res = await fetch(`/api/files?${qs.toString()}`, { headers: reqHeaders });
          if (res.status === 401) {
            throw Object.assign(new Error('กรุณาเข้าสู่ระบบใหม่'), { status: 401 });
          }
          if (!res.ok) {
            const ed = await res.json().catch(() => ({}));
            throw new Error(ed.error || `HTTP ${res.status}`);
          }
          const data = await res.json();
          for (const sub of data.folders || []) {
            if (sub?.id && !sub.readOnly && !visited.has(sub.id)) queue.push(sub.id);
          }
          if (!data.readOnly) {
            for (const f of data.files || []) {
              if (!f?.id || seenFileIds.has(f.id)) continue;
              if (f.readOnly) continue;
              if (f.status === 'completed' || f.status === 'rejected') continue;
              const roles = Array.isArray(f.roles) ? f.roles : [];
              if (roles.includes('HEAD') && roles.includes('PCQI')) continue;
              if ((user.role === 'HEAD' || user.role === 'PCQI') && roles.includes(user.role)) continue;
              seenFileIds.add(f.id);
              found.push(f);
              if (found.length >= MAX_BATCH) break;
            }
          }
          const next = data.nextPageToken || null;
          if (next && next === token) break;
          token = next;
        } while (token && found.length < MAX_BATCH);
      }

      found.sort((a, b) => {
        const aPartial = (a.roles?.length || 0) > 0 ? 0 : 1;
        const bPartial = (b.roles?.length || 0) > 0 ? 0 : 1;
        if (aPartial !== bPartial) return aPartial - bPartial;
        return String(a.name || '').localeCompare(String(b.name || ''), 'th');
      });
      return found;
    };

    try {
      let incoming: any[] | null = null;
      let totalCount = 0;
      let primaryErr = '';

      try {
        const r = await fetch(`/api/pending-files?limit=${MAX_BATCH}`, { headers: reqHeaders });
        if (r.status === 401) {
          logout();
          setMsg('ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง');
          return { ok: false, added: 0, total: 0, message: 'กรุณาเข้าสู่ระบบใหม่', tone: 'error' as const };
        }
        const ct = r.headers.get('content-type') || '';
        const d = ct.includes('application/json') ? await r.json().catch(() => null) : null;
        if (r.ok && d && Array.isArray(d.files)) {
          incoming = d.files;
          totalCount = Number(d.total) || d.files.length;
        } else {
          primaryErr = d?.error || `HTTP ${r.status}`;
        }
      } catch (err: any) {
        primaryErr = err?.message || 'เครือข่ายขัดข้อง';
      }

      // ถ้า endpoint หลักขัดข้องหรือยังไม่อัปเดต ให้สลับไปดึงผ่าน /api/files อัตโนมัติ
      if (incoming === null) {
        try {
          const fallbackFiles = await pullViaFilesApi();
          incoming = fallbackFiles;
          totalCount = fallbackFiles.length;
        } catch (fbErr: any) {
          if (fbErr?.status === 401) {
            logout();
            setMsg('ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง');
            return { ok: false, added: 0, total: 0, message: 'กรุณาเข้าสู่ระบบใหม่', tone: 'error' as const };
          }
          const detail = primaryErr || fbErr?.message || '';
          return {
            ok: false,
            added: 0,
            total: 0,
            message: detail ? `ดึงเอกสารรอตรวจไม่สำเร็จ (${detail})` : 'ดึงเอกสารรอตรวจไม่สำเร็จ',
            tone: 'error' as const
          };
        }
      }

      if (!incoming.length) {
        return { ok: true, added: 0, total: 0, message: 'ไม่มีเอกสารรอตรวจ', tone: 'info' as const };
      }
      const existing = new Set(selectedBatch.map(x => x.id));
      const slots = Math.max(0, MAX_BATCH - selectedBatch.length);
      if (slots === 0) {
        return { ok: true, added: 0, total: totalCount || incoming.length, message: `คิวเต็มแล้ว (${MAX_BATCH} ไฟล์)`, tone: 'warn' as const };
      }
      const toAdd = incoming.filter(f => !existing.has(f.id)).slice(0, slots);
      if (!toAdd.length) {
        return { ok: true, added: 0, total: totalCount || incoming.length, message: 'เอกสารรอตรวจอยู่ในคิวครบแล้ว', tone: 'info' as const };
      }
      setSelectedBatch(prev => {
        const seen = new Set(prev.map(x => x.id));
        const rem = Math.max(0, MAX_BATCH - prev.length);
        const add = toAdd.filter(f => !seen.has(f.id)).slice(0, rem);
        return add.length ? [...prev, ...add] : prev;
      });
      if (!selectedBatch.length && toAdd[0]?.id) {
        setFocusFileId(toAdd[0].id);
      }
      return {
        ok: true,
        added: toAdd.length,
        total: totalCount || incoming.length,
        message: `ดึงรอตรวจแล้ว ${toAdd.length} ไฟล์`,
        tone: 'success' as const
      };
    } catch (err: any) {
      const detail = err?.message || '';
      return {
        ok: false,
        added: 0,
        total: 0,
        message: detail ? `ดึงเอกสารรอตรวจไม่สำเร็จ (${detail})` : 'ดึงเอกสารรอตรวจไม่สำเร็จ',
        tone: 'error' as const
      };
    } finally {
      setPullingPending(false);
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
    if (f.readOnly) {
      setMsg('โฟลเดอร์นี้ตั้งค่าเป็นอ่านอย่างเดียว (ไม่ต้องเซ็น)');
      setTimeout(() => setMsg(''), 2600);
      return;
    }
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
          <img
            src="/favicon.svg"
            alt="EasySign Drive"
            width={44}
            height={44}
            draggable={false}
            className="w-11 h-11 shrink-0 drop-shadow-md select-none"
          />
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
  const signableVisibleDocs = visibleFiles.filter(f => !f.readOnly);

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
  const isSignableDaily = f => f.status !== 'completed' && f.status !== 'rejected' && !f.readOnly;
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

  const resetDocsFilters = () => {
    setQuery('');
    setFilterYear('');
    setFilterMonth('');
    setSortBy('name_asc');
    setStatusFilter(defaultStatus);
    setPageIdx(0);
  };

  const resetDailyFilters = () => {
    setDailyQuery('');
    setDailyYear('');
    setDailyMonth('');
    setDailyStatusFilter(defaultStatus);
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
      {/* เมนูข้างซ้ายสำหรับคอม (ย่อ/ขยายด้านล่าง) */}
      <aside className={`hidden sm:flex sm:flex-col shrink-0 bg-white border-r border-slate-200/80 justify-between overflow-hidden transition-[width] duration-200 ease-out ${
        sidebarCollapsed ? 'w-[68px]' : 'w-[228px]'
      }`}>
        <div className="flex flex-col min-h-0">
          {/* ส่วนหัวโลโก้ */}
          <div className={`h-14 px-3.5 flex items-center border-b border-slate-100 shrink-0 ${sidebarCollapsed ? 'justify-center px-0' : ''}`}>
            <button
              type="button"
              onClick={() => { setTab('home'); loadDashboard(true); }}
              title="EasySign Drive — หน้าแรก"
              className="flex items-center min-w-0 text-left focus:outline-none group"
            >
              <img
                src="/favicon.svg"
                alt="EasySign Drive"
                width={36}
                height={36}
                draggable={false}
                className="w-9 h-9 shrink-0 drop-shadow-sm select-none transition-transform duration-150 group-hover:scale-[1.03]"
              />
              {!sidebarCollapsed && (
                <div className="ml-2.5 min-w-0 whitespace-nowrap overflow-hidden">
                  <h1 className="text-[13.5px] font-bold text-slate-900 leading-tight truncate tracking-tight">EasySign Drive</h1>
                  <p className="text-[10.5px] text-slate-500 truncate mt-0.5">ระบบเซ็นเอกสาร PDF</p>
                </div>
              )}
            </button>
          </div>

          {/* รายการเมนูหลัก */}
          <nav aria-label="เมนูหลัก" className="px-2.5 py-3 space-y-1">
            {!sidebarCollapsed && (
              <p className="px-2.5 pb-1 text-[10px] font-semibold text-slate-400 tracking-wide">
                เมนูหลัก
              </p>
            )}
            {navItems.filter(item => item.id !== 'profile').map(item => {
              const isActive = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  title={item.badge > 0 ? `${item.label} (${fmtNum(item.badge)})` : item.label}
                  onClick={() => {
                    setTab(item.id);
                    if (item.id === 'home') { loadDashboard(true); refreshFolderPrefs(); }
                    if (item.id === 'docs') refreshFolderPrefs();
                    if (item.id === 'daily') { refreshFolderPrefs(); loadDaily(dailyDate); }
                  }}
                  className={`group relative w-full h-10 flex items-center rounded-xl text-[13px] transition-all duration-150 ${
                    sidebarCollapsed ? 'justify-center px-0' : 'px-2.5 gap-2.5'
                  } ${
                    isActive
                      ? 'bg-blue-50/90 text-blue-950 font-semibold ring-1 ring-inset ring-blue-200/75 shadow-2xs'
                      : 'text-slate-600 font-medium hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  {isActive && !sidebarCollapsed && (
                    <span
                      className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-5 rounded-r-full bg-blue-900"
                      aria-hidden="true"
                    />
                  )}
                  <span className={`relative w-7 h-7 rounded-lg grid place-items-center shrink-0 transition-colors ${
                    isActive
                      ? 'text-blue-900'
                      : 'text-slate-400 group-hover:text-slate-700'
                  }`}>
                    {item.icon}
                    {sidebarCollapsed && item.badge > 0 && (
                      <span className={`absolute -top-1 -right-1.5 min-w-[16px] h-4 px-1 rounded-full text-white text-[9px] font-bold grid place-items-center tabular-nums shadow-sm ring-2 ring-white ${
                        item.badgeTone === 'amber' ? 'bg-amber-600' : 'bg-emerald-600'
                      }`}>
                        {item.badge > 99 ? '99+' : fmtNum(item.badge)}
                      </span>
                    )}
                  </span>
                  {!sidebarCollapsed && (
                    <div className="flex-1 min-w-0 flex items-center gap-2 overflow-hidden whitespace-nowrap">
                      <span className="flex-1 text-left truncate">{item.label}</span>
                      {item.badge > 0 && (
                        <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold tabular-nums shrink-0 leading-none ${
                          item.badgeTone === 'amber'
                            ? isActive ? 'bg-amber-100 text-amber-800 ring-1 ring-inset ring-amber-200' : 'bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-200/80'
                            : isActive ? 'bg-emerald-100 text-emerald-800 ring-1 ring-inset ring-emerald-200' : 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200/80'
                        }`}>
                          {fmtNum(item.badge)}
                        </span>
                      )}
                    </div>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* ส่วนล่าง: โปรไฟล์ผู้ใช้ + ปุ่มย่อ/ขยาย */}
        <div className="border-t border-slate-100 p-2.5 space-y-1.5 shrink-0 bg-slate-50/40">
          <button
            type="button"
            title={`${user.name} (${ROLES[user.role]}) — เปิดโปรไฟล์`}
            onClick={() => { setTab('profile'); refreshFolderPrefs(); }}
            className={`group relative w-full flex items-center rounded-xl transition-all duration-150 ${
              sidebarCollapsed ? 'justify-center h-10 p-0' : 'p-2 gap-2.5 text-left'
            } ${
              tab === 'profile'
                ? 'bg-blue-50/90 ring-1 ring-inset ring-blue-200/80 shadow-2xs'
                : 'hover:bg-white hover:ring-1 hover:ring-inset hover:ring-slate-200/80'
            }`}
          >
            <span className="w-8 h-8 rounded-lg bg-gradient-to-br from-blue-900 to-indigo-800 text-white text-xs font-bold grid place-items-center shrink-0 shadow-xs ring-2 ring-white">
              {(user.name || user.username || 'U').slice(0, 1).toUpperCase()}
            </span>
            {!sidebarCollapsed && (
              <>
                <div className="min-w-0 flex-1 overflow-hidden">
                  <p className="text-xs font-semibold text-slate-900 truncate leading-tight">{user.name}</p>
                  <p className="text-[10px] text-slate-500 truncate mt-0.5 leading-tight">
                    <span className="font-semibold text-blue-900">{ROLES[user.role]}</span> · @{user.username}
                  </p>
                </div>
                <svg className="w-3.5 h-3.5 text-slate-300 group-hover:text-slate-500 shrink-0 transition-colors" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                  <path fillRule="evenodd" d="M7.22 4.22a.75.75 0 0 1 1.06 0l5.25 5.25a.75.75 0 0 1 0 1.06l-5.25 5.25a.75.75 0 0 1-1.06-1.06L11.94 10 7.22 5.28a.75.75 0 0 1 0-1.06Z" clipRule="evenodd" />
                </svg>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={toggleSidebar}
            title={sidebarCollapsed ? 'ขยายเมนู' : 'ย่อเมนู'}
            aria-label={sidebarCollapsed ? 'ขยายเมนู' : 'ย่อเมนู'}
            className={`w-full h-8 flex items-center rounded-lg text-[11px] font-medium text-slate-500 hover:text-slate-800 hover:bg-slate-200/60 transition-colors ${
              sidebarCollapsed ? 'justify-center px-0' : 'px-2.5 gap-2'
            }`}
          >
            <svg className={`w-3.5 h-3.5 shrink-0 transition-transform duration-200 ${sidebarCollapsed ? 'rotate-180' : ''}`} viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
              <path fillRule="evenodd" d="M12.78 15.78a.75.75 0 0 1-1.06 0l-5.25-5.25a.75.75 0 0 1 0-1.06l5.25-5.25a.75.75 0 1 1 1.06 1.06L8.06 10l4.72 4.72a.75.75 0 0 1 0 1.06Z" clipRule="evenodd" />
            </svg>
            {!sidebarCollapsed && <span className="truncate">ย่อแถบเมนู</span>}
          </button>
        </div>
      </aside>

      <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
      {tab !== 'batch' && (
      <header className="shrink-0 z-20 bg-white/92 backdrop-blur-md border-b border-slate-200/80">
        {/* แถบบนหลัก: ความสูง ระยะขอบ และแนวจัดวางเท่ากันทุกหน้า (รวมหน้าเซ็น) */}
        <div className="w-full px-3 sm:px-5 lg:px-6 h-11 sm:h-12 flex items-center gap-2 sm:gap-3">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <img
              src="/favicon.svg"
              alt="EasySign Drive"
              width={34}
              height={34}
              draggable={false}
              className="sm:hidden w-[34px] h-[34px] shrink-0 drop-shadow-sm select-none"
            />
            <div className="min-w-0">
              <h2 className="text-sm sm:text-[15px] font-bold text-slate-900 leading-tight truncate whitespace-nowrap">
                {tab === 'home' ? 'หน้าแรก' : tab === 'docs' ? 'เอกสาร' : tab === 'daily' ? 'รายวัน' : 'โปรไฟล์'}
              </h2>
              <p className="sm:hidden text-[10px] text-slate-500 truncate leading-tight">
                {user.name} · <span className="text-blue-900 font-medium">{ROLES[user.role]}</span>
              </p>
            </div>
          </div>

          {tab !== 'profile' && (
            <div className="ml-auto shrink-0 flex items-center justify-end gap-1.5">
              {tab === 'home' && (
                <span className="hidden sm:inline-flex items-center gap-1.5 rounded-lg bg-slate-50 border border-slate-200/80 px-2.5 h-8 text-[11px] font-medium text-slate-600 whitespace-nowrap tabular-nums shrink-0">
                  <CalendarIcon />
                  <span>วันนี้ {formatThaiDate(todayBangkok())}</span>
                </span>
              )}

              {(tab === 'docs' || tab === 'daily') && (() => {
                const isDocs = tab === 'docs';
                const isFilterOpen = isDocs ? filterOpen : dailyFilterOpen;
                const toggleFilter = () => (isDocs ? setFilterOpen(v => !v) : setDailyFilterOpen(v => !v));
                const activeFilterCount = isDocs ? docsActiveCount : dailyActiveCount;
                const resetFilters = isDocs ? resetDocsFilters : resetDailyFilters;
                const isSelectActive = isDocs ? selectMode : dailySelectMode;
                const selectDisabled = !isSelectActive && (isDocs ? (isReadOnlyStatus || signableVisibleDocs.length === 0) : signableVisibleItems.length === 0);
                const toggleSelect = () => (isDocs ? setSelectMode(prev => !prev) : setDailySelectMode(prev => !prev));
                return (
                  <>
                    {activeFilterCount > 0 && (
                      <button
                        type="button"
                        onClick={resetFilters}
                        title="ล้างตัวกรองทั้งหมด"
                        aria-label="ล้างตัวกรองทั้งหมด"
                        className="shrink-0 h-8 px-2 sm:px-2.5 rounded-lg border border-rose-200/90 bg-rose-50/85 hover:bg-rose-100 text-[10.5px] sm:text-[11px] font-semibold text-rose-700 inline-flex items-center gap-1 whitespace-nowrap transition-colors"
                      >
                        <span className="text-xs leading-none" aria-hidden="true">×</span>
                        <span className="sm:hidden">ล้าง</span>
                        <span className="hidden sm:inline">ล้างตัวกรอง</span>
                      </button>
                    )}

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
                      className={`relative overflow-hidden shrink-0 w-[80px] sm:w-[104px] h-8 inline-flex items-center justify-center gap-1.5 rounded-lg border text-[11px] sm:text-xs font-semibold whitespace-nowrap transition-all duration-200 hover:-translate-y-px active:translate-y-0 active:scale-[0.96] disabled:opacity-35 disabled:shadow-none disabled:hover:translate-y-0 ${
                        isSelectActive
                          ? 'bg-emerald-600 hover:bg-emerald-700 border-emerald-600 text-white shadow-sm shadow-emerald-950/20 ring-2 ring-emerald-500/25'
                          : 'btn-select-shine bg-blue-900 hover:bg-blue-800 border-blue-900 text-white shadow-sm shadow-blue-950/25'
                      }`}
                    >
                      <span key={isSelectActive ? 'icon-done' : 'icon-pick'} className="select-icon-pop inline-flex items-center justify-center shrink-0">
                        {isSelectActive ? (
                          <svg className="w-4 h-4" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                            <path fillRule="evenodd" d="M10 18a8 8 0 1 0 0-16 8 8 0 0 0 0 16Zm3.857-9.809a.75.75 0 0 0-1.214-.882l-3.483 4.79-1.88-1.88a.75.75 0 1 0-1.06 1.061l2.5 2.5a.75.75 0 0 0 1.137-.089l4-5.5Z" clipRule="evenodd" />
                          </svg>
                        ) : (
                          <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <path d="M11 6h9" />
                            <path d="M11 12h9" />
                            <path d="M11 18h9" />
                            <path d="m3.5 6 1.6 1.6 2.8-2.8" />
                            <path d="m3.5 12 1.6 1.6 2.8-2.8" />
                            <circle cx="5.5" cy="18" r="1.4" />
                          </svg>
                        )}
                      </span>
                      <span key={isSelectActive ? 'lbl-done' : 'lbl-pick'} className="select-label-in inline-flex items-center">
                        <span className="sm:hidden">{isSelectActive ? 'เสร็จสิ้น' : 'เลือก'}</span>
                        <span className="hidden sm:inline">{isSelectActive ? 'เสร็จสิ้น' : 'เลือกเซ็น'}</span>
                      </span>
                    </button>
                  </>
                );
              })()}

              <button
                className="shrink-0 inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-medium w-8 sm:w-auto sm:px-2.5 h-8 text-xs disabled:opacity-50 transition-colors"
                onClick={() => (tab === 'docs' ? load(folderId) : tab === 'daily' ? loadDaily(dailyDate, true) : loadDashboard())}
                disabled={tab === 'docs' ? loading : tab === 'daily' ? dailyLoading : dashLoading}
                title="รีเฟรช"
                aria-label="รีเฟรช"
              >
                <RefreshIcon spin={tab === 'docs' ? loading : tab === 'daily' ? dailyLoading : dashLoading} />
                <span className="hidden sm:inline">รีเฟรช</span>
              </button>
            </div>
          )}
        </div>

      </header>
      )}

      {tab === 'home' && (
        <main className="flex-1 min-h-0 w-full px-3 sm:px-5 lg:px-6 py-2.5 sm:py-3 overflow-y-auto thin-scroll">
          <div className="w-full space-y-2.5 sm:space-y-3">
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

            {/* โฟลเดอร์ที่ปักหมุด (ทางลัดเข้าโฟลเดอร์ประจำ) */}
            {pinnedItems.length > 0 && (
              <section className="rounded-2xl bg-white border border-slate-200/80 shadow-sm px-3 h-10 sm:h-11 flex items-center gap-2 min-w-0">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-700 whitespace-nowrap shrink-0">
                  <span className="text-amber-500 inline-flex items-center">
                    <PinIcon filled />
                  </span>
                  <span className="hidden sm:inline">ปักหมุด</span>
                  <span className="text-[10px] font-semibold text-slate-400 tabular-nums">{visiblePinnedItems.length}</span>
                </span>

                <span className="h-4 w-px bg-slate-200/90 shrink-0" aria-hidden="true" />

                <div className="relative flex-1 min-w-0">
                  <div ref={pinScrollRef} className="flex items-center gap-1.5 overflow-x-auto thin-scroll pr-4">
                    {visiblePinnedItems.map(p => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => openPinned(p)}
                        title={p.path ? `${p.path} / ${p.name}` : p.name}
                        className="shrink-0 inline-flex items-center gap-1 rounded-lg border border-slate-200/85 bg-slate-50/80 hover:bg-blue-50 hover:border-blue-200 text-slate-700 hover:text-blue-950 h-6.5 px-2 max-w-[148px] text-[10px] sm:text-[11px] font-medium transition-colors"
                      >
                        <svg className="w-3 h-3 shrink-0 text-amber-500" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                          <path d="M2.25 6.75A2.25 2.25 0 0 1 4.5 4.5h4.379a2.25 2.25 0 0 1 1.59.659l1.06 1.06a.75.75 0 0 0 .531.22H19.5a2.25 2.25 0 0 1 2.25 2.25v9A2.25 2.25 0 0 1 19.5 19.94h-15a2.25 2.25 0 0 1-2.25-2.25v-10.94Z" />
                        </svg>
                        <span className="truncate">{p.name}</span>
                      </button>
                    ))}
                  </div>
                  <div className="pointer-events-none absolute inset-y-0 right-0 w-5 bg-gradient-to-l from-white to-transparent" aria-hidden="true" />
                </div>

                <button
                  type="button"
                  onClick={openPinManager}
                  className="shrink-0 px-2 h-6 rounded-md text-[11px] font-semibold text-slate-500 hover:text-blue-900 hover:bg-slate-100 whitespace-nowrap transition-colors"
                >
                  จัดการ
                </button>
              </section>
            )}

            {/* ภาพรวมเปรียบเทียบทั้งหมด + การเซ็นล่าสุด */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 sm:gap-3 items-stretch">
              {/* การ์ดเปรียบเทียบความคืบหน้าทั้งหมด */}
              {(() => {
                const completed = Number(dash?.completed || 0);
                const waitingPcqiPartial = Number(dash?.waitingPcqiPartial || 0);
                const waitingHeadPartial = Number(dash?.waitingHeadPartial || 0);
                const unsignedCount = Number(dash?.unsignedCount || 0);
                const rejectedCount = Number(dash?.rejectedCount || 0);
                const waitingHead = Number(dash?.waitingHead || 0);
                const waitingPcqi = Number(dash?.waitingPcqi || 0);

                const totalDocs = Number(dash?.totalDocs ?? (completed + waitingPcqiPartial + waitingHeadPartial + unsignedCount + rejectedCount));
                const headSignedDocs = Number(dash?.headSignedDocs ?? (completed + waitingPcqiPartial));
                const pcqiSignedDocs = Number(dash?.pcqiSignedDocs ?? (completed + waitingHeadPartial));
                const actionableDocs = completed + waitingPcqiPartial + waitingHeadPartial + unsignedCount;
                const safeTotal = totalDocs > 0 ? totalDocs : 1;
                const safeActionable = actionableDocs > 0 ? actionableDocs : 1;

                const pct = (n: number, denom = safeTotal) => (denom > 0 ? Math.round((n / denom) * 100) : 0);
                const fmtPct = (n: number, denom = safeTotal) => {
                  if (n <= 0 || denom <= 0) return '0%';
                  if (n >= denom) return '100%';
                  const p = (n / denom) * 100;
                  if (p < 0.1) return '<0.1%';
                  if (p < 1 || p > 99) {
                    if (p > 99.9) return '>99.9%';
                    return `${p.toFixed(1)}%`;
                  }
                  return `${Math.round(p)}%`;
                };
                const completedPct = totalDocs > 0 ? pct(completed, totalDocs) : 0;
                const completedPctLabel = totalDocs > 0 ? fmtPct(completed, totalDocs) : '0%';
                const headPctLabel = actionableDocs > 0 ? fmtPct(headSignedDocs, actionableDocs) : '0%';
                const pcqiPctLabel = actionableDocs > 0 ? fmtPct(pcqiSignedDocs, actionableDocs) : '0%';

                const segments = [
                  { id: 'completed', label: 'อนุมัติครบ', hint: 'เซ็นครบทั้ง 2 ฝ่าย', count: completed, color: '#10b981' },
                  { id: 'head_partial', label: 'หัวหน้าเซ็นแล้ว', hint: 'รอ PCQI เซ็นต่อ', count: waitingPcqiPartial, color: '#f59e0b' },
                  { id: 'pcqi_partial', label: 'PCQI เซ็นแล้ว', hint: 'รอหัวหน้าเซ็นต่อ', count: waitingHeadPartial, color: '#0ea5e9' },
                  { id: 'unsigned', label: 'ยังไม่เริ่มเซ็น', hint: 'ยังไม่มีใครเซ็น', count: unsignedCount, color: '#94a3b8' },
                  { id: 'rejected', label: 'ไม่อนุมัติ', hint: 'ส่งกลับแก้ไข', count: rejectedCount, color: '#f43f5e' }
                ];

                // SVG Donut calculations
                const radius = 44;
                const stroke = 11;
                const circumference = 2 * Math.PI * radius;
                const segSum = segments.reduce((s, x) => s + x.count, 0);
                let cumulativeOffset = 0;
                const arcs = segSum > 0
                  ? segments
                      .filter(s => s.count > 0)
                      .map(s => {
                        const length = (s.count / segSum) * circumference;
                        const arc = { ...s, length, offset: cumulativeOffset };
                        cumulativeOffset += length;
                        return arc;
                      })
                  : [];

                const comparisonRows = [
                  {
                    id: 'HEAD',
                    label: 'หัวหน้าเซ็นแล้ว',
                    meta: waitingHead > 0 ? `ค้าง ${fmtNum(waitingHead)}` : actionableDocs > 0 ? 'ครบ' : '',
                    done: headSignedDocs,
                    total: actionableDocs,
                    denom: safeActionable,
                    pctLabel: headPctLabel,
                    isMyTurn: user.role === 'HEAD' && waitingHead > 0,
                    dotCls: 'bg-amber-500',
                    barCls: 'bg-amber-500',
                    numCls: 'text-amber-700',
                    badgeCls: 'bg-amber-50 text-amber-800 border-amber-200/80',
                    rowCls: user.role === 'HEAD'
                      ? 'bg-amber-50/55 ring-1 ring-inset ring-amber-300/80 hover:bg-amber-50/80'
                      : 'hover:bg-amber-50/45',
                    turnCls: 'bg-amber-500 text-white shadow-2xs',
                    onClick: () => { changeStatus('wait_head'); setTab('docs'); }
                  },
                  {
                    id: 'PCQI',
                    label: 'PCQI เซ็นแล้ว',
                    meta: waitingPcqi > 0 ? `ค้าง ${fmtNum(waitingPcqi)}` : actionableDocs > 0 ? 'ครบ' : '',
                    done: pcqiSignedDocs,
                    total: actionableDocs,
                    denom: safeActionable,
                    pctLabel: pcqiPctLabel,
                    isMyTurn: user.role === 'PCQI' && waitingPcqi > 0,
                    dotCls: 'bg-sky-500',
                    barCls: 'bg-sky-500',
                    numCls: 'text-sky-700',
                    badgeCls: 'bg-sky-50 text-sky-800 border-sky-200/80',
                    rowCls: user.role === 'PCQI'
                      ? 'bg-sky-50/55 ring-1 ring-inset ring-sky-300/80 hover:bg-sky-50/80'
                      : 'hover:bg-sky-50/45',
                    turnCls: 'bg-sky-600 text-white shadow-2xs',
                    onClick: () => { changeStatus('wait_pcqi'); setTab('docs'); }
                  }
                ];

                const secondaryStates = [
                  {
                    id: 'unsigned',
                    label: 'ยังไม่เริ่มเซ็น',
                    count: unsignedCount,
                    pctLabel: totalDocs > 0 ? fmtPct(unsignedCount, segSum || safeTotal) : '0%',
                    dotCls: 'bg-slate-400',
                    numCls: 'text-slate-700',
                    hoverCls: 'hover:bg-slate-100/70',
                    onClick: () => { changeStatus('all'); setTab('docs'); }
                  },
                  {
                    id: 'rejected',
                    label: 'ไม่อนุมัติ',
                    count: rejectedCount,
                    pctLabel: totalDocs > 0 ? fmtPct(rejectedCount, segSum || safeTotal) : '0%',
                    dotCls: 'bg-rose-500',
                    numCls: 'text-rose-700',
                    hoverCls: 'hover:bg-rose-50/70',
                    onClick: () => { changeStatus('rejected'); setTab('docs'); }
                  }
                ];

                return (
                  <section className="lg:col-span-7 rounded-2xl bg-white border border-slate-200/80 shadow-sm overflow-hidden flex flex-col">
                    <div className="shrink-0 px-3.5 h-9 border-b border-slate-100 flex items-center justify-between gap-2">
                      <h3 className="text-xs sm:text-[13px] font-bold text-slate-900 truncate">ภาพรวมเปรียบเทียบทั้งหมด</h3>
                      <span className="shrink-0 inline-flex items-center gap-1 rounded-lg bg-slate-100 border border-slate-200/70 px-2 h-5.5 text-[10px] font-semibold text-slate-700 tabular-nums whitespace-nowrap">
                        <span>ทั้งหมด</span>
                        <span className="font-bold text-blue-950">{dashLoading && !dash ? '…' : fmtNum(totalDocs)}</span>
                        <span>ฉบับ</span>
                      </span>
                    </div>

                    {dashLoading && !dash ? (
                      <div className="flex-1 flex flex-col justify-between animate-pulse">
                        <div className="px-3 py-3 sm:px-3.5 flex flex-col sm:flex-row items-center gap-3.5 flex-1">
                          <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-full border-[11px] border-slate-100 shrink-0" />
                          <div className="flex-1 w-full space-y-3">
                            {Array.from({ length: 2 }, (_, i) => (
                              <div key={i} className="space-y-1.5">
                                <div className="h-3 w-3/5 bg-slate-100 rounded" />
                                <div className="h-2 w-full bg-slate-100 rounded-full" />
                              </div>
                            ))}
                          </div>
                        </div>
                        <div className="grid grid-cols-2 divide-x divide-slate-100 border-t border-slate-100 bg-slate-50/45">
                          {Array.from({ length: 2 }, (_, i) => (
                            <div key={i} className="px-3 py-2 flex items-center justify-between">
                              <div className="h-3 w-16 bg-slate-100 rounded" />
                              <div className="h-3.5 w-10 bg-slate-100 rounded" />
                            </div>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <div className="flex-1 flex flex-col justify-between">
                        {/* ส่วนหลัก: กราฟโดนัทอนุมัติครบ + เปรียบเทียบหัวหน้า vs PCQI แบบกระชับ */}
                        <div className="px-3 py-2.5 sm:px-3.5 sm:py-3 flex flex-col sm:flex-row items-center gap-3 sm:gap-4 flex-1">
                          {/* Clickable Donut chart */}
                          <button
                            type="button"
                            onClick={() => { changeStatus('completed'); setTab('docs'); }}
                            title="ดูเอกสารที่อนุมัติครบแล้ว"
                            className="relative w-24 h-24 sm:w-28 sm:h-28 shrink-0 flex items-center justify-center rounded-full hover:scale-[1.02] transition-transform focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40"
                          >
                            <svg className="w-full h-full -rotate-90" viewBox="0 0 112 112" role="img" aria-label={`สัดส่วนเอกสารทั้งหมด อนุมัติครบ ${completedPct} เปอร์เซ็นต์`}>
                              <circle
                                cx="56"
                                cy="56"
                                r={radius}
                                fill="none"
                                stroke="#f1f5f9"
                                strokeWidth={stroke}
                              />
                              {arcs.map(arc => (
                                <circle
                                  key={arc.id}
                                  cx="56"
                                  cy="56"
                                  r={radius}
                                  fill="none"
                                  stroke={arc.color}
                                  strokeWidth={stroke}
                                  strokeDasharray={`${Math.max(0, arc.length - (arcs.length > 1 ? 2 : 0))} ${circumference}`}
                                  strokeDashoffset={-arc.offset}
                                  strokeLinecap={arcs.length === 1 ? 'round' : 'butt'}
                                  className="transition-all duration-500 ease-out"
                                >
                                  <title>{`${arc.label} (${arc.hint}): ${fmtNum(arc.count)} ฉบับ (${fmtPct(arc.count, segSum)})`}</title>
                                </circle>
                              ))}
                            </svg>
                            <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
                              <span className="text-lg sm:text-xl font-bold text-slate-900 tabular-nums leading-none">
                                {completedPctLabel}
                              </span>
                              <span className="text-[9px] font-semibold text-emerald-700 mt-0.5">อนุมัติครบ</span>
                              <span className="text-[8.5px] text-slate-400 tabular-nums leading-none mt-0.5">
                                {fmtNum(completed)} / {fmtNum(totalDocs)}
                              </span>
                            </div>
                          </button>

                          {/* 2 แถบเปรียบเทียบ: หัวหน้า vs PCQI (แสดงครบในแถวเดียว) */}
                          <div className="flex-1 w-full min-w-0 space-y-1.5">
                            {comparisonRows.map(row => {
                              const barWidth = row.done > 0 ? Math.max(3, Math.min(100, (row.done / row.denom) * 100)) : 0;
                              return (
                                <button
                                  key={row.id}
                                  type="button"
                                  onClick={row.onClick}
                                  className={`w-full text-left px-2.5 py-2 rounded-xl transition-colors ${row.rowCls}`}
                                >
                                  <div className="flex items-center justify-between gap-2 text-[11px] leading-tight whitespace-nowrap">
                                    <span className="inline-flex items-center gap-1.5 shrink-0">
                                      <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${row.dotCls}`} aria-hidden="true" />
                                      <span className="font-bold text-slate-800">{row.label}</span>
                                      {row.meta && (
                                        <span className="text-[10px] font-medium text-slate-500 tabular-nums">
                                          · {row.meta}
                                        </span>
                                      )}
                                      {row.isMyTurn && (
                                        <span
                                          title="ส่วนที่รอคุณดำเนินการ"
                                          aria-label="ส่วนที่รอคุณดำเนินการ"
                                          className={`shrink-0 w-4 h-4 rounded inline-grid place-items-center ${row.turnCls}`}
                                        >
                                          <svg className="w-2.5 h-2.5" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                                            <path fillRule="evenodd" d="M10.868 2.884c-.321-.772-1.415-.772-1.736 0l-1.83 4.401-4.753.381c-.833.067-1.171 1.107-.536 1.651l3.62 3.102-1.106 4.637c-.194.813.691 1.456 1.405 1.02L10 15.591l4.069 2.485c.713.436 1.598-.207 1.404-1.02l-1.106-4.637 3.62-3.102c.635-.544.297-1.584-.536-1.65l-4.752-.382-1.831-4.401Z" clipRule="evenodd" />
                                          </svg>
                                        </span>
                                      )}
                                    </span>
                                    <span className="shrink-0 inline-flex items-center gap-1 tabular-nums">
                                      <span className="text-[10px] font-semibold text-slate-500">
                                        <strong className={`text-[11px] font-bold ${row.numCls}`}>{fmtNum(row.done)}</strong>
                                        <span> / {fmtNum(row.total)}</span>
                                      </span>
                                      <span className={`rounded border px-1 py-px text-[9.5px] font-bold leading-tight ${row.badgeCls}`}>
                                        {row.pctLabel}
                                      </span>
                                    </span>
                                  </div>
                                  <div className="mt-1.5 h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                                    <div
                                      className={`h-full rounded-full transition-all duration-500 ease-out ${row.barCls}`}
                                      style={{ width: `${barWidth}%` }}
                                    />
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {/* แถวล่างกระชับ: ยังไม่เริ่มเซ็น / ไม่อนุมัติ */}
                        <div className="grid grid-cols-2 divide-x divide-slate-100 border-t border-slate-100 bg-slate-50/45">
                          {secondaryStates.map(st => (
                            <button
                              key={st.id}
                              type="button"
                              onClick={st.onClick}
                              className={`px-3 py-1.5 text-left transition-colors flex items-center justify-between gap-2 whitespace-nowrap ${st.hoverCls}`}
                            >
                              <span className="inline-flex items-center gap-1.5">
                                <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${st.dotCls}`} aria-hidden="true" />
                                <span className="text-[10.5px] font-semibold text-slate-700">{st.label}</span>
                              </span>
                              <span className="shrink-0 inline-flex items-baseline gap-1 tabular-nums">
                                <strong className={`text-xs font-bold ${st.numCls}`}>{fmtNum(st.count)}</strong>
                                <span className="text-[9.5px] text-slate-400">{st.pctLabel}</span>
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </section>
                );
              })()}

              {/* ประวัติการเซ็นล่าสุด */}
              {(() => {
                const rawRecent = Array.isArray(dash?.recent) ? dash.recent : [];
                const seenIds = new Set<string>();
                const recentItems = rawRecent.filter((r: any) => {
                  const key = String(r?.file_id || '');
                  if (!key || seenIds.has(key)) return false;
                  seenIds.add(key);
                  return true;
                });

                return (
                  <section className="lg:col-span-5 rounded-2xl bg-white border border-slate-200/80 shadow-sm overflow-hidden flex flex-col">
                    <div className="shrink-0 px-3.5 h-9 sm:h-10 border-b border-slate-100 flex items-center justify-between gap-2">
                      <h3 className="text-[13px] sm:text-sm font-bold text-slate-900 truncate">การเซ็นล่าสุด</h3>
                      {recentItems.length > 0 && (
                        <span className="shrink-0 inline-flex items-center rounded-lg bg-slate-100 border border-slate-200/70 px-2 h-6 text-[10px] sm:text-[11px] font-semibold text-slate-600 tabular-nums whitespace-nowrap">
                          {fmtNum(recentItems.length)} ฉบับ
                        </span>
                      )}
                    </div>

                    <div className="max-h-[290px] lg:max-h-[330px] overflow-y-auto thin-scroll divide-y divide-slate-100 flex-1">
                      {dashLoading && !dash ? (
                        <div className="divide-y divide-slate-100">
                          {Array.from({ length: 5 }, (_, i) => (
                            <div key={i} className="px-3.5 py-2 flex items-center gap-2.5 animate-pulse">
                              <div className="w-7 h-7 rounded-lg bg-slate-100 shrink-0" />
                              <div className="flex-1 space-y-1.5">
                                <div className="h-3 rounded bg-slate-100" style={{ width: `${55 + (i % 3) * 14}%` }} />
                                <div className="h-2 rounded bg-slate-100" style={{ width: '36%' }} />
                              </div>
                              <div className="h-2.5 w-12 rounded bg-slate-100 shrink-0" />
                            </div>
                          ))}
                        </div>
                      ) : recentItems.length ? recentItems.map((r: any) => {
                        const displayName = String(r.file_name || r.name || 'เอกสาร').replace(/\.pdf$/i, '');
                        const pagesList = Array.isArray(r.pages) && r.pages.length ? r.pages : [r.page];
                        const pagesText = pagesList.length > 3
                          ? `${pagesList.length} หน้า`
                          : `หน้า ${pagesList.join(', ')}`;
                        const fullPath = r.folder_path
                          ? String(r.folder_path).split('/').map(s => s.trim()).filter(Boolean).join(' / ')
                          : '';
                        const isDone = r.doc_status === 'completed';
                        const isRej = r.doc_status === 'rejected';
                        const statusMeta = isDone
                          ? { label: 'อนุมัติครบ', textCls: 'text-emerald-700', boxCls: 'bg-emerald-50 text-emerald-600 border-emerald-200/70' }
                          : isRej
                            ? { label: 'ไม่อนุมัติ', textCls: 'text-rose-600', boxCls: 'bg-rose-50 text-rose-600 border-rose-200/70' }
                            : { label: 'รอเซ็นต่อ', textCls: 'text-amber-700', boxCls: 'bg-amber-50 text-amber-600 border-amber-200/70' };
                        return (
                          <button
                            key={r.file_id}
                            type="button"
                            onClick={() => {
                              setDailyStatusFilter('all');
                              setDailyQuery(r.file_name || '');
                              if (r.doc_date) selectDailyDate(r.doc_date);
                              else loadDaily(dailyDate);
                              setTab('daily');
                            }}
                            title={fullPath ? `${r.file_name} (${fullPath})` : r.file_name}
                            className="group w-full text-left px-3 sm:px-3.5 py-2.5 hover:bg-slate-50/90 active:bg-slate-100/80 flex items-start gap-2.5 transition-colors"
                          >
                            <span className={`mt-0.5 inline-flex items-center justify-center w-7 h-7 rounded-lg border shrink-0 ${statusMeta.boxCls}`} aria-hidden="true">
                              {isDone ? (
                                <svg className="w-3.5 h-3.5" viewBox="0 0 20 20" fill="currentColor">
                                  <path fillRule="evenodd" d="M16.704 4.153a.75.75 0 0 1 .143 1.052l-8 10.5a.75.75 0 0 1-1.127.075l-4.5-4.5a.75.75 0 0 1 1.06-1.06l3.894 3.893 7.48-9.817a.75.75 0 0 1 1.05-.143Z" clipRule="evenodd" />
                                </svg>
                              ) : isRej ? (
                                <svg className="w-3.5 h-3.5" viewBox="0 0 20 20" fill="currentColor">
                                  <path d="M6.28 5.22a.75.75 0 0 0-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 1 0 1.06 1.06L10 11.06l3.72 3.72a.75.75 0 1 0 1.06-1.06L11.06 10l3.72-3.72a.75.75 0 0 0-1.06-1.06L10 8.94 6.28 5.22Z" />
                                </svg>
                              ) : (
                                <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1">
                                  <circle cx="12" cy="12" r="8.5" />
                                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 7.5v4.5l3 1.8" />
                                </svg>
                              )}
                            </span>

                            <div className="min-w-0 flex-1 space-y-0.5">
                              <div className="flex items-start justify-between gap-2">
                                <p className="min-w-0 flex-1 text-[12px] font-semibold text-slate-800 group-hover:text-blue-950 truncate leading-snug">
                                  {displayName}
                                </p>
                                <div className="shrink-0 flex items-center gap-0.5 text-right tabular-nums">
                                  <span className="text-[10px] text-slate-400 whitespace-nowrap leading-snug">
                                    {formatRecentTime(r.signed_at)}
                                  </span>
                                  <svg className="w-3.5 h-3.5 text-slate-300 group-hover:text-blue-800 group-hover:translate-x-0.5 transition-all shrink-0" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                                    <path fillRule="evenodd" d="M7.22 4.22a.75.75 0 0 1 1.06 0l5.25 5.25a.75.75 0 0 1 0 1.06l-5.25 5.25a.75.75 0 0 1-1.06-1.06L11.94 10 7.22 5.28a.75.75 0 0 1 0-1.06Z" clipRule="evenodd" />
                                  </svg>
                                </div>
                              </div>
                              <p className="text-[10px] leading-tight flex items-center gap-1 text-slate-400">
                                <span className={`font-semibold shrink-0 ${statusMeta.textCls}`}>{statusMeta.label}</span>
                                <span aria-hidden="true">·</span>
                                <span className="shrink-0 tabular-nums">{pagesText}</span>
                              </p>
                              {fullPath && (
                                <p className="text-[10px] text-slate-400 leading-snug break-words flex items-start gap-1 pt-0.5">
                                  <svg className="w-3 h-3 mt-px shrink-0 text-amber-400" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                                    <path d="M2.25 6.75A2.25 2.25 0 0 1 4.5 4.5h4.379a2.25 2.25 0 0 1 1.59.659l1.06 1.06a.75.75 0 0 0 .531.22H19.5a2.25 2.25 0 0 1 2.25 2.25v9A2.25 2.25 0 0 1 19.5 19.94h-15a2.25 2.25 0 0 1-2.25-2.25v-10.94Z" />
                                  </svg>
                                  <span className="min-w-0 flex-1">{fullPath}</span>
                                </p>
                              )}
                            </div>
                          </button>
                        );
                      }) : (
                        <div className="h-full min-h-[180px] p-6 flex flex-col items-center justify-center text-center gap-1">
                          <p className="text-xs font-medium text-slate-500">ยังไม่มีประวัติการเซ็น</p>
                          <p className="text-[11px] text-slate-400">เมื่อเซ็นเอกสารแล้ว รายการล่าสุดจะแสดงที่นี่</p>
                        </div>
                      )}
                    </div>
                  </section>
                );
              })()}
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
            onPullPending={pullPendingDocs}
            pullingPending={pullingPending}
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
          const hasHead = uniqueRoles.includes('HEAD');
          const hasPcqi = uniqueRoles.includes('PCQI');
          const signable = isSignableDaily(f);
          const checked = selectedIdSet.has(f.id);
          const displayName = String(f.name || 'เอกสาร').replace(/\.pdf$/i, '');

          return (
            <button
              key={f.id}
              type="button"
              onClick={() => (dailySelectMode && signable ? toggleBatchFile(f) : handleFileClick(f))}
              className={`group w-full text-left px-2.5 py-1 min-h-[32px] flex items-center gap-1.5 transition-colors ${
                checked
                  ? 'bg-blue-50/75 shadow-[inset_3px_0_0_#1e3a8a]'
                  : dailySelectMode && !signable
                    ? 'opacity-50 hover:bg-slate-50/60'
                    : 'hover:bg-slate-50/90 active:bg-slate-100/70'
              }`}
            >
              {dailySelectMode && (
                signable ? (
                  <SelectBox checked={checked} />
                ) : (
                  <span className="w-[18px] h-[18px] shrink-0" aria-hidden="true" />
                )
              )}

              <span className="inline-flex items-center justify-center w-5 h-5 rounded-[5px] bg-rose-50/90 text-rose-600 border border-rose-100/90 text-[7px] font-bold tracking-tight shrink-0 select-none">
                PDF
              </span>

              <div className="flex-1 min-w-0">
                <p className="text-[11px] sm:text-xs font-medium text-slate-800 group-hover:text-blue-950 truncate leading-snug" title={f.name}>
                  {displayName}
                </p>
                {dailyGroupBy !== 'folder' && f.folderPath && (
                  <p className="text-[9.5px] text-slate-400 truncate leading-tight" title={f.folderPath}>{f.folderPath}</p>
                )}
              </div>

              <div className="shrink-0 flex items-center gap-1.5">
                {!dailySelectMode && checked && (
                  <span className="inline-flex items-center gap-0.5 rounded-md bg-blue-900 px-1.5 py-0.5 text-[9.5px] font-semibold text-white whitespace-nowrap leading-none">
                    <svg className="w-2.5 h-2.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M5 13l4 4L19 7" />
                    </svg>
                    <span>เลือก</span>
                  </span>
                )}
                {f.readOnly && (
                  <span className="inline-flex items-center rounded-md bg-amber-50 border border-amber-200/90 px-1.5 py-0.5 text-[9.5px] font-semibold text-amber-800 whitespace-nowrap leading-none">
                    อ่าน
                  </span>
                )}
                <FileStatusChips
                  isRejected={f.status === 'rejected'}
                  isCompleted={f.status === 'completed'}
                  hasHead={hasHead}
                  hasPcqi={hasPcqi}
                  userRole={user.role}
                />
                {!dailySelectMode && (
                  <svg className="w-3.5 h-3.5 text-slate-300 group-hover:text-blue-800 group-hover:translate-x-0.5 transition-all shrink-0 hidden sm:block" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                    <path fillRule="evenodd" d="M7.22 4.22a.75.75 0 0 1 1.06 0l5.25 5.25a.75.75 0 0 1 0 1.06l-5.25 5.25a.75.75 0 0 1-1.06-1.06L11.94 10 7.22 5.28a.75.75 0 0 1 0-1.06Z" clipRule="evenodd" />
                  </svg>
                )}
              </div>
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
          <main className="flex-1 min-h-0 w-full px-3 sm:px-5 lg:px-6 py-2.5 sm:py-3 flex flex-col overflow-hidden">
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
                  <div className="shrink-0 flex items-center justify-between gap-2 px-2.5 sm:px-3 h-9 border-b border-blue-200/60 bg-blue-50/45">
                    {dailySelectMode ? (
                      <div className="flex-1 min-w-0 flex items-center gap-1.5 overflow-x-auto thin-scroll">
                        <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-blue-900 shrink-0">
                          <CheckSquareSolidIcon className="w-3.5 h-3.5" />
                          <span className="hidden sm:inline">เลือก:</span>
                        </span>
                        <div className="inline-flex items-center p-0.5 rounded-lg bg-white border border-slate-200/90 shadow-2xs gap-0.5 shrink-0">
                          {[5, 10, 20].map(n => (
                            <button
                              key={n}
                              type="button"
                              disabled={signableVisibleItems.length === 0}
                              onClick={() => selectFirstN(signableVisibleItems, n)}
                              title={`เลือก ${n} ไฟล์แรก`}
                              className="h-[22px] min-w-[24px] px-1.5 rounded-[5px] text-[10px] font-semibold text-slate-600 hover:bg-blue-50 hover:text-blue-950 tabular-nums disabled:opacity-35 transition-colors"
                            >
                              {n}
                            </button>
                          ))}
                          <span className="w-px h-3 bg-slate-200/90 mx-0.5" aria-hidden="true" />
                          <button
                            type="button"
                            disabled={signableVisibleItems.length === 0}
                            onClick={() => selectFirstN(signableVisibleItems, signableVisibleItems.length)}
                            title={`เลือกทั้งหมด ${fmtNum(signableVisibleItems.length)} ไฟล์`}
                            className="h-[22px] px-2 rounded-[5px] text-[10px] font-semibold text-blue-900 hover:bg-blue-50 tabular-nums whitespace-nowrap disabled:opacity-35 transition-colors"
                          >
                            ทั้งหมด
                          </button>
                        </div>
                        {selectedBatch.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setSelectedBatch([])}
                            className="shrink-0 h-6 px-1.5 rounded-md text-[10px] font-medium text-slate-500 hover:text-rose-600 hover:bg-rose-50/90 whitespace-nowrap transition-colors"
                          >
                            ล้าง
                          </button>
                        )}
                      </div>
                    ) : (
                      <div className="flex-1 min-w-0 flex items-center gap-1.5">
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-blue-950 truncate tabular-nums">
                          <CheckSquareSolidIcon className="w-3.5 h-3.5 text-blue-900" />
                          <span>เลือกไว้ {fmtNum(selectedBatch.length)} ไฟล์</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => setSelectedBatch([])}
                          className="shrink-0 h-6 px-1.5 rounded-md text-[10px] font-medium text-slate-500 hover:text-rose-600 hover:bg-rose-50/90 whitespace-nowrap transition-colors"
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
                      title={`ไปหน้าเซ็นเอกสาร (${fmtNum(selectedBatch.length)}/${fmtNum(MAX_BATCH)} ไฟล์)`}
                      className="shrink-0 h-[26px] px-2.5 sm:px-3 inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 active:scale-[0.98] text-white text-[11px] font-semibold disabled:opacity-40 shadow-2xs whitespace-nowrap tabular-nums transition-all"
                    >
                      <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" aria-hidden="true">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M16.862 4.487a2.1 2.1 0 1 1 2.97 2.97L7.5 19.79 3 21l1.21-4.5L16.862 4.487Z" />
                      </svg>
                      <span>{selectedBatch.length > 0 ? `เซ็น (${fmtNum(selectedBatch.length)})` : 'เซ็น'}</span>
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
                                    <button
                                      type="button"
                                      role="checkbox"
                                      aria-checked={groupAllSelected ? true : groupSomeSelected ? 'mixed' : false}
                                      aria-label={`เลือกทั้งกลุ่ม ${g.label}`}
                                      title={groupAllSelected ? `ยกเลิกทั้งกลุ่ม ${g.label}` : `เลือกทั้งกลุ่ม ${g.label} (${fmtNum(groupSignable.length)} ไฟล์)`}
                                      onClick={() => toggleDailyGroupFiles(groupSignable)}
                                      className="group inline-flex items-center justify-center shrink-0 rounded-[5px] focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-700/40"
                                    >
                                      <SelectBox checked={groupAllSelected} indeterminate={groupSomeSelected} />
                                    </button>
                                  ) : (
                                    <span className="w-[18px] h-[18px] shrink-0" aria-hidden="true" />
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
          <main className="flex-1 min-h-0 w-full px-3 sm:px-5 lg:px-6 py-2.5 sm:py-3 overflow-y-auto thin-scroll">
            <div className="w-full space-y-2.5 sm:space-y-3">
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
                      {countUserSigs(savedSigs)}/3
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 flex-1">
                    {[0, 1, 2].map(idx => {
                      const item = savedSigs[idx];
                      const primarySigIdx = getPrimarySigIdx(user, savedSigs);
                      const isPrimary = Boolean(item) && idx === primarySigIdx;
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
                              className={`text-[9px] font-bold px-1.5 rounded leading-[15px] whitespace-nowrap ${
                                isPrimary
                                  ? 'bg-blue-900 text-white'
                                  : 'bg-white border border-slate-200 text-slate-500'
                              }`}
                            >
                              {isPrimary ? `#${idx + 1} · หลัก` : `#${idx + 1}`}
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
                          onClick={() => {
                            setProfilePadSlot(idx);
                            setProfilePadOpen(true);
                          }}
                          className="min-h-[100px] sm:min-h-[120px] rounded-xl border border-dashed border-slate-300 bg-slate-50/40 hover:bg-blue-50/50 hover:border-blue-300 flex flex-col items-center justify-center gap-0.5 text-slate-400 hover:text-blue-900 transition-colors"
                        >
                          <span className="text-lg leading-none font-light">+</span>
                          <span className="text-[10px] font-medium">เพิ่ม #{idx + 1}</span>
                        </button>
                      );
                    })}
                  </div>
                </section>
              </div>

              {/* การจัดการโฟลเดอร์ (ส่วนกลาง): กระชับ ไม่ให้กางจนกว่าจะปลดล็อคแอดมิน */}
              <section className="rounded-2xl bg-white border border-slate-200/80 shadow-sm overflow-hidden">
                <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                  {adminToken ? (
                    <button
                      type="button"
                      aria-expanded={folderSectionOpen}
                      onClick={() => setFolderSectionOpen(v => !v)}
                      className="flex-1 min-w-0 flex items-center gap-2.5 text-left group"
                    >
                      <span className="w-7 h-7 rounded-lg grid place-items-center shrink-0 bg-emerald-50 text-emerald-700">
                        <LockIcon className="w-3.5 h-3.5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <h3 className="text-[13px] sm:text-sm font-bold text-slate-900 truncate">การจัดการโฟลเดอร์</h3>
                          <span className="inline-flex items-center rounded-md bg-emerald-50 border border-emerald-200/80 px-1.5 py-px text-[9.5px] font-semibold text-emerald-700 whitespace-nowrap">
                            แอดมิน
                          </span>
                          <svg
                            className={`w-3.5 h-3.5 text-slate-400 group-hover:text-slate-600 transition-transform duration-200 shrink-0 ${folderSectionOpen ? 'rotate-180' : ''}`}
                            viewBox="0 0 20 20"
                            fill="currentColor"
                            aria-hidden="true"
                          >
                            <path fillRule="evenodd" d="M5.22 8.22a.75.75 0 0 1 1.06 0L10 11.94l3.72-3.72a.75.75 0 1 1 1.06 1.06l-4.25 4.25a.75.75 0 0 1-1.06 0L5.22 9.28a.75.75 0 0 1 0-1.06Z" clipRule="evenodd" />
                          </svg>
                        </div>
                        <p className="text-[11px] text-slate-500 truncate tabular-nums">
                          {lockedFolder ? `ล็อค: ${lockedFolder.name} · ` : ''}
                          {readOnlyFolders.length > 0 ? `อ่าน ${fmtNum(readOnlyFolders.length)}` : 'อ่าน 0'}
                          {' · '}
                          {hiddenFolders.length > 0 ? `ซ่อน ${fmtNum(hiddenFolders.length)}` : 'ซ่อน 0'}
                        </p>
                      </div>
                    </button>
                  ) : (
                    <div className="flex-1 min-w-0 flex items-center gap-2.5">
                      <span className="w-7 h-7 rounded-lg grid place-items-center shrink-0 bg-slate-100 text-blue-900">
                        <LockIcon className="w-3.5 h-3.5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <h3 className="text-[13px] sm:text-sm font-bold text-slate-900 truncate">การจัดการโฟลเดอร์</h3>
                        <p className="text-[11px] text-slate-500 truncate tabular-nums">
                          {lockedFolder ? `ล็อค: ${lockedFolder.name} · ` : ''}
                          {readOnlyFolders.length > 0 ? `อ่าน ${fmtNum(readOnlyFolders.length)}` : 'อ่าน 0'}
                          {' · '}
                          {hiddenFolders.length > 0 ? `ซ่อน ${fmtNum(hiddenFolders.length)}` : 'ซ่อน 0'}
                        </p>
                      </div>
                    </div>
                  )}

                  <div className="shrink-0 flex items-center gap-1.5">
                    {adminToken && (
                      <button
                        type="button"
                        onClick={lockAdminSession}
                        className="h-8 px-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 text-xs font-medium whitespace-nowrap transition-colors"
                      >
                        ออกจากโหมดแก้ไข
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={folderPrefsSaving}
                      onClick={openFolderPicker}
                      className="h-8 px-3 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-2xs disabled:opacity-50 whitespace-nowrap transition-colors"
                    >
                      {adminToken ? (
                        <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                          <path d="M2.25 6.75A2.25 2.25 0 0 1 4.5 4.5h4.379a2.25 2.25 0 0 1 1.59.659l1.06 1.06a.75.75 0 0 0 .531.22H19.5a2.25 2.25 0 0 1 2.25 2.25v9A2.25 2.25 0 0 1 19.5 19.94h-15a2.25 2.25 0 0 1-2.25-2.25v-10.94Z" />
                        </svg>
                      ) : (
                        <LockIcon className="w-3.5 h-3.5" />
                      )}
                      <span>{adminToken ? 'จัดการ' : 'เข้าแก้ไข'}</span>
                    </button>
                  </div>
                </div>

                {folderPrefsMsg && (
                  <p role="status" className={`px-3.5 pb-2 text-[11px] font-medium ${folderPrefsMsg.includes('ไม่') ? 'text-rose-600' : 'text-emerald-700'}`}>
                    {folderPrefsMsg}
                  </p>
                )}

                {adminToken && folderSectionOpen && (
                  <div className="border-t border-slate-100 bg-slate-50/45 divide-y divide-slate-100">
                    {/* แสดงแถวยกเลิกเฉพาะกรณีมีค่าจำกัดโฟลเดอร์เริ่มต้นค้างจากค่าเดิม */}
                    {lockedFolder && (
                      <div className="px-3.5 py-2.5 flex items-center justify-between gap-2 bg-amber-50/40">
                        <div className="min-w-0 flex items-center gap-2">
                          <LockIcon className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                          <div className="min-w-0">
                            <span className="text-[11.5px] font-semibold text-slate-800 block truncate">
                              จำกัดโฟลเดอร์เริ่มต้นค้างอยู่: {lockedFolder.name}
                            </span>
                            {lockedFolder.path && lockedFolder.path !== lockedFolder.name && (
                              <span className="text-[10px] text-slate-400 block truncate">{lockedFolder.path}</span>
                            )}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={folderPrefsSaving}
                          onClick={() => requireAdminThen(t => persistFolderPrefs(null, hiddenFolders, readOnlyFolders, 'ยกเลิกการจำกัดโฟลเดอร์เริ่มต้นแล้ว', t))}
                          className="shrink-0 h-7 px-2.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-[11px] font-semibold whitespace-nowrap disabled:opacity-50 transition-colors"
                        >
                          ยกเลิก
                        </button>
                      </div>
                    )}

                    {/* แถวโฟลเดอร์อ่านอย่างเดียว (ไม่ต้องเซ็น) */}
                    <div className="px-3.5 py-2.5 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-slate-800">
                          <EyeIcon className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                          <span>อ่านอย่างเดียว / ไม่ต้องเซ็น ({fmtNum(readOnlyFolders.length)})</span>
                        </span>
                        {readOnlyFolders.length > 0 ? (
                          <button
                            type="button"
                            disabled={folderPrefsSaving}
                            onClick={() =>
                              requireAdminThen(t =>
                                persistFolderPrefs(lockedFolder, hiddenFolders, [], 'เปลี่ยนโฟลเดอร์ทั้งหมดกลับเป็นโหมดเขียนแล้ว', t)
                              )
                            }
                            className="text-[10.5px] font-semibold text-slate-500 hover:text-emerald-700 whitespace-nowrap disabled:opacity-40"
                          >
                            เปลี่ยนเป็นเขียนทั้งหมด
                          </button>
                        ) : (
                          <span className="text-[10.5px] text-slate-400 whitespace-nowrap">ยังไม่มี</span>
                        )}
                      </div>

                      {readOnlyFolders.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto thin-scroll">
                          {readOnlyFolders.map(ro => (
                            <span
                              key={ro.id}
                              title={ro.path || ro.name}
                              className="inline-flex items-center gap-1 rounded-lg border border-amber-200/90 bg-amber-50/70 pl-2 pr-1 h-7 text-[11px] font-medium text-amber-900 max-w-full"
                            >
                              <span className="truncate max-w-[180px]">{ro.name}</span>
                              <button
                                type="button"
                                disabled={folderPrefsSaving}
                                onClick={() =>
                                  requireAdminThen(t =>
                                    persistFolderPrefs(
                                      lockedFolder,
                                      hiddenFolders,
                                      readOnlyFolders.filter(x => x.id !== ro.id),
                                      `เปลี่ยน "${ro.name}" เป็นโหมดเขียนแล้ว`,
                                      t
                                    )
                                  )
                                }
                                title={`เปลี่ยน "${ro.name}" กลับเป็นโหมดเขียน`}
                                className="px-1.5 h-5 rounded bg-white hover:bg-emerald-50 text-slate-500 hover:text-emerald-700 text-[9.5px] font-semibold shrink-0 disabled:opacity-40 transition-colors"
                              >
                                เขียน
                              </button>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* แถวโฟลเดอร์ที่ซ่อน */}
                    <div className="px-3.5 py-2.5 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-slate-800">
                          <EyeOffIcon className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                          <span>โฟลเดอร์ที่ซ่อน ({fmtNum(hiddenFolders.length)})</span>
                        </span>
                        {hiddenFolders.length > 0 ? (
                          folderPickerClearConfirm ? (
                            <span className="inline-flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => setFolderPickerClearConfirm(false)}
                                className="text-[10px] font-medium text-slate-500 hover:text-slate-800 px-1.5 py-0.5 rounded"
                              >
                                ยกเลิก
                              </button>
                              <button
                                type="button"
                                disabled={folderPrefsSaving}
                                onClick={() => {
                                  setFolderPickerClearConfirm(false);
                                  requireAdminThen(t => persistFolderPrefs(lockedFolder, [], readOnlyFolders, 'แสดงโฟลเดอร์ที่ซ่อนทั้งหมดแล้ว', t));
                                }}
                                className="text-[10px] font-semibold text-white bg-rose-600 hover:bg-rose-700 px-2 py-0.5 rounded-md disabled:opacity-50"
                              >
                                ยืนยันล้าง
                              </button>
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => requireAdminThen(() => setFolderPickerClearConfirm(true))}
                              className="text-[10.5px] font-semibold text-slate-500 hover:text-rose-600 whitespace-nowrap"
                            >
                              แสดงทั้งหมด
                            </button>
                          )
                        ) : (
                          <span className="text-[10.5px] text-slate-400 whitespace-nowrap">ยังไม่มี</span>
                        )}
                      </div>

                      {hiddenFolders.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto thin-scroll">
                          {hiddenFolders.map(h => (
                            <span
                              key={h.id}
                              title={h.path || h.name}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white pl-2 pr-1 h-7 text-[11px] font-medium text-slate-700 max-w-full"
                            >
                              <span className="truncate max-w-[180px]">{h.name}</span>
                              <button
                                type="button"
                                disabled={folderPrefsSaving}
                                onClick={() =>
                                  requireAdminThen(t =>
                                    persistFolderPrefs(
                                      lockedFolder,
                                      hiddenFolders.filter(x => x.id !== h.id),
                                      readOnlyFolders,
                                      `แสดงโฟลเดอร์ "${h.name}" แล้ว`,
                                      t
                                    )
                                  )
                                }
                                title={`แสดง "${h.name}"`}
                                className="w-5 h-5 rounded hover:bg-emerald-50 text-slate-400 hover:text-emerald-700 grid place-items-center shrink-0 disabled:opacity-40 transition-colors"
                              >
                                <EyeIcon className="w-3 h-3" />
                              </button>
                            </span>
                          ))}
                        </div>
                      )}

                      <p className="text-[10.5px] text-slate-400">
                        กด «จัดการ» เพื่อเปลี่ยนโหมดและดูคำอธิบายทั้งหมด
                      </p>
                    </div>
                  </div>
                )}
              </section>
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
      <main className="flex-1 min-h-0 w-full px-3 sm:px-5 lg:px-6 py-2.5 sm:py-3 flex flex-col gap-2">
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
                            lockedFolder ? (
                              <span title={`ล็อคไว้ที่ ${lockedFolder.name}`} className="inline-flex items-center text-blue-900">
                                <LockIcon className="w-3 h-3" />
                              </span>
                            ) : (
                              <svg className="w-3 h-3 shrink-0 text-blue-900" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                                <path d="M2 5.5A2.5 2.5 0 0 1 4.5 3h3.379a2.5 2.5 0 0 1 1.768.732l.621.622a1 1 0 0 0 .707.292H15.5A2.5 2.5 0 0 1 18 7.146V14.5A2.5 2.5 0 0 1 15.5 17h-11A2.5 2.5 0 0 1 2 14.5v-9Z" />
                              </svg>
                            )
                          )}
                          <span className="max-w-[140px] sm:max-w-[240px] truncate">{b.name}</span>
                        </button>
                      </span>
                    );
                  }) : (
                    <span className="px-1 text-slate-400">PDF</span>
                  )}
                </nav>
                <span className="shrink-0 ml-auto text-[11px] font-semibold text-slate-400 tabular-nums">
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
          {visiblePinnedItems.length > 0 && (
            <div className="shrink-0 flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 border-b border-slate-100 bg-slate-50/60">
              <span className="shrink-0 h-6 inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 whitespace-nowrap">
                <span className="text-amber-500 inline-flex items-center">
                  <PinIcon filled />
                </span>
                <span className="hidden sm:inline">ปักหมุด</span>
              </span>
              <div className="flex-1 min-w-0 flex items-center gap-1.5 overflow-x-auto thin-scroll">
                {visiblePinnedItems.map(p => {
                  const isActive = folderId === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => openPinned(p)}
                      title={p.path ? `${p.path} / ${p.name}` : p.name}
                      className={`shrink-0 inline-flex items-center gap-1 rounded-lg border h-6 px-2 max-w-[165px] text-[10px] sm:text-[11px] font-medium transition-colors ${
                        isActive
                          ? 'bg-blue-900 border-blue-900 text-white shadow-2xs'
                          : 'bg-white hover:bg-blue-50/80 border-slate-200/90 hover:border-blue-200 text-slate-700 hover:text-blue-950'
                      }`}
                    >
                      <span className="truncate">{p.name}</span>
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={openPinManager}
                className="shrink-0 px-2 h-6 rounded-md text-[10px] font-semibold text-slate-500 hover:text-blue-900 hover:bg-slate-200/60 whitespace-nowrap transition-colors"
              >
                จัดการ ({pinnedItems.length})
              </button>
            </div>
          )}

          {/* แถบเลือกหลายไฟล์ (กะทัดรัด เรียบร้อย รูปแบบเดียวกับหน้ารายวัน) */}
          {(selectMode || selectedBatch.length > 0) && (
            <div className="shrink-0 flex items-center justify-between gap-2 px-2.5 sm:px-3 h-9 border-b border-blue-200/60 bg-blue-50/45">
              {selectMode ? (
                <div className="flex-1 min-w-0 flex items-center gap-1.5 overflow-x-auto thin-scroll">
                  <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-blue-900 shrink-0">
                    <CheckSquareSolidIcon className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">เลือก:</span>
                  </span>
                  <div className="inline-flex items-center p-0.5 rounded-lg bg-white border border-slate-200/90 shadow-2xs gap-0.5 shrink-0">
                    {[5, 10, 20].map(n => (
                      <button
                        key={n}
                        type="button"
                        disabled={selectingAll || signableVisibleDocs.length === 0}
                        onClick={() => selectFirstN(signableVisibleDocs, n)}
                        title={`เลือก ${n} ไฟล์แรก`}
                        className="h-[22px] min-w-[24px] px-1.5 rounded-[5px] text-[10px] font-semibold text-slate-600 hover:bg-blue-50 hover:text-blue-950 tabular-nums disabled:opacity-35 transition-colors"
                      >
                        {n}
                      </button>
                    ))}
                    <span className="w-px h-3 bg-slate-200/90 mx-0.5" aria-hidden="true" />
                    <button
                      type="button"
                      disabled={selectingAll || signableVisibleDocs.length === 0}
                      onClick={() => selectFirstN(signableVisibleDocs, signableVisibleDocs.length)}
                      title={`เลือกทั้งหมดในหน้านี้ (${fmtNum(signableVisibleDocs.length)} ไฟล์)`}
                      className="h-[22px] px-2 rounded-[5px] text-[10px] font-semibold text-blue-900 hover:bg-blue-50 tabular-nums whitespace-nowrap disabled:opacity-35 transition-colors"
                    >
                      ทั้งหมด
                    </button>
                  </div>
                  <button
                    type="button"
                    disabled={selectingAll || selectedBatch.length >= MAX_BATCH}
                    onClick={selectAllAcrossPages}
                    title={`ดึงไฟล์จากทุกหน้าในโฟลเดอร์นี้ตามตัวกรองปัจจุบัน (สูงสุด ${fmtNum(MAX_BATCH)} ไฟล์)`}
                    className="shrink-0 inline-flex items-center justify-center gap-1 rounded-lg border border-blue-200/80 bg-white hover:bg-blue-50 text-blue-900 px-2 h-[26px] text-[10px] font-semibold whitespace-nowrap disabled:opacity-35 shadow-2xs transition-colors"
                  >
                    {selectingAll && (
                      <span className="w-2.5 h-2.5 rounded-full border-[1.5px] border-blue-300 border-t-blue-900 animate-spin shrink-0" />
                    )}
                    <span>{selectingAll ? 'กำลังดึง…' : 'ทุกหน้า'}</span>
                  </button>
                  {selectedBatch.length > 0 && (
                    <button
                      type="button"
                      disabled={selectingAll}
                      onClick={() => setSelectedBatch([])}
                      className="shrink-0 h-6 px-1.5 rounded-md text-[10px] font-medium text-slate-500 hover:text-rose-600 hover:bg-rose-50/90 disabled:opacity-35 whitespace-nowrap transition-colors"
                    >
                      ล้าง
                    </button>
                  )}
                </div>
              ) : (
                <div className="flex-1 min-w-0 flex items-center gap-1.5">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-blue-950 truncate tabular-nums">
                    <CheckSquareSolidIcon className="w-3.5 h-3.5 text-blue-900" />
                    <span>เลือกไว้ {fmtNum(selectedBatch.length)} ไฟล์</span>
                  </span>
                  <button
                    type="button"
                    disabled={selectingAll}
                    onClick={() => setSelectedBatch([])}
                    className="shrink-0 h-6 px-1.5 rounded-md text-[10px] font-medium text-slate-500 hover:text-rose-600 hover:bg-rose-50/90 whitespace-nowrap transition-colors"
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
                title={`ไปหน้าเซ็นเอกสาร (${fmtNum(selectedBatch.length)}/${fmtNum(MAX_BATCH)} ไฟล์)`}
                className="shrink-0 h-[26px] px-2.5 sm:px-3 inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 active:scale-[0.98] text-white text-[11px] font-semibold disabled:opacity-40 shadow-2xs whitespace-nowrap tabular-nums transition-all"
              >
                <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M16.862 4.487a2.1 2.1 0 1 1 2.97 2.97L7.5 19.79 3 21l1.21-4.5L16.862 4.487Z" />
                </svg>
                <span>{selectedBatch.length > 0 ? `เซ็น (${fmtNum(selectedBatch.length)})` : 'เซ็น'}</span>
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
                              ? 'bg-white border-amber-200/90 shadow-2xs hover:border-amber-300'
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
                          <span className="flex-1 text-[11px] sm:text-xs font-medium text-slate-800 truncate">{f.name}</span>
                          {f.readOnly && (
                            <span className="shrink-0 inline-flex items-center rounded bg-amber-50 border border-amber-200/90 px-1 py-px text-[9px] font-semibold text-amber-800 leading-tight">
                              อ่าน
                            </span>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => togglePin(f)}
                          title={isPinned ? 'เลิกปักหมุดโฟลเดอร์นี้' : 'ปักหมุดโฟลเดอร์ที่ใช้บ่อย'}
                          aria-label={isPinned ? `เลิกปักหมุด ${f.name}` : `ปักหมุด ${f.name}`}
                          className={`w-6 h-6 mr-1 rounded-md grid place-items-center shrink-0 transition-all ${
                            isPinned
                              ? 'text-amber-500 hover:bg-amber-50'
                              : 'text-slate-300 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100 hover:text-amber-500 hover:bg-amber-50'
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

            {/* รายการไฟล์ PDF: แถวกระชับ เรียบร้อย สถานะชัดเจนในป้ายเดียว */}
            {visibleFiles.length > 0 && (
              <div className="space-y-1">
                <div className="flex items-center justify-between px-0.5">
                  <span className="text-[11px] font-semibold text-slate-500 flex items-center gap-1.5">
                    <span>ไฟล์ PDF</span>
                    <span className="px-1.5 py-0 rounded-full bg-slate-100 text-slate-600 text-[10px] font-bold tabular-nums leading-[15px]">
                      {fmtNum(visibleFiles.length)}
                    </span>
                  </span>
                  {selectMode && (
                    <span className="text-[10.5px] text-blue-900 font-medium">แตะรายการเพื่อเลือก</span>
                  )}
                </div>
                <div className="rounded-xl border border-slate-200/80 divide-y divide-slate-100 bg-white overflow-hidden shadow-2xs">
                  {visibleFiles.map(f => {
                    const uniqueRoles = [...new Set(f.roles)];
                    const hasHead = uniqueRoles.includes('HEAD');
                    const hasPcqi = uniqueRoles.includes('PCQI');
                    const checked = selectedBatch.some(x => x.id === f.id);
                    const displayName = String(f.name || 'เอกสาร').replace(/\.pdf$/i, '');
                    const isRejected = statusFilter === 'rejected' || f.status === 'rejected';
                    const isCompleted = statusFilter === 'completed' || f.status === 'completed';
                    const rejMeta = isRejected && f.rejection
                      ? [
                          f.rejection.name ? `โดย ${f.rejection.name}${f.rejection.role ? ` (${ROLES[f.rejection.role] || f.rejection.role})` : ''}` : '',
                          f.rejection.reason || ''
                        ].filter(Boolean).join(' · ')
                      : '';

                    return (
                      <button
                        key={f.id}
                        type="button"
                        className={`group w-full text-left px-2.5 py-1 min-h-[32px] flex items-center gap-1.5 transition-colors ${
                          checked
                            ? 'bg-blue-50/75 shadow-[inset_3px_0_0_#1e3a8a]'
                            : selectMode && f.readOnly
                              ? 'opacity-50 hover:bg-slate-50/60'
                              : pressedId === f.id
                                ? 'bg-blue-100/70'
                                : 'hover:bg-slate-50/90 active:bg-slate-100/70'
                        }`}
                        onClick={() => (selectMode && !f.readOnly ? toggleBatchFile(f) : handleFileClick(f))}
                      >
                        {selectMode && (
                          !f.readOnly ? (
                            <SelectBox checked={checked} />
                          ) : (
                            <span className="w-[18px] h-[18px] shrink-0" aria-hidden="true" />
                          )
                        )}

                        <span className="inline-flex items-center justify-center w-5 h-5 rounded-[5px] bg-rose-50/90 text-rose-600 border border-rose-100/90 text-[7px] font-bold tracking-tight shrink-0 select-none">
                          PDF
                        </span>

                        <div className="flex-1 min-w-0">
                          <p className="text-[11px] sm:text-xs font-medium text-slate-800 group-hover:text-blue-950 truncate leading-snug" title={f.name}>
                            {displayName}
                          </p>
                          {rejMeta && (
                            <p className="text-[9.5px] text-rose-600/85 truncate leading-tight" title={rejMeta}>
                              {rejMeta}
                            </p>
                          )}
                        </div>

                        <div className="shrink-0 flex items-center gap-1.5">
                          {!selectMode && checked && (
                            <span className="inline-flex items-center gap-0.5 rounded-md bg-blue-900 px-1.5 py-0.5 text-[9.5px] font-semibold text-white whitespace-nowrap leading-none">
                              <svg className="w-2.5 h-2.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                <path d="M5 13l4 4L19 7" />
                              </svg>
                              <span>เลือก</span>
                            </span>
                          )}
                          {f.readOnly && (
                            <span className="inline-flex items-center rounded-md bg-amber-50 border border-amber-200/90 px-1.5 py-0.5 text-[9.5px] font-semibold text-amber-800 whitespace-nowrap leading-none">
                              อ่าน
                            </span>
                          )}
                          <FileStatusChips
                            isRejected={isRejected}
                            isCompleted={isCompleted}
                            hasHead={hasHead}
                            hasPcqi={hasPcqi}
                            userRole={user.role}
                          />
                          {!selectMode && (
                            <svg className="w-3.5 h-3.5 text-slate-300 group-hover:text-blue-800 group-hover:translate-x-0.5 transition-all shrink-0 hidden sm:block" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                              <path fillRule="evenodd" d="M7.22 4.22a.75.75 0 0 1 1.06 0l5.25 5.25a.75.75 0 0 1 0 1.06l-5.25 5.25a.75.75 0 0 1-1.06-1.06L11.94 10 7.22 5.28a.75.75 0 0 1 0-1.06Z" clipRule="evenodd" />
                            </svg>
                          )}
                        </div>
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
      <nav
        aria-label="เมนูมือถือ"
        className="sm:hidden shrink-0 z-20 bg-white/95 backdrop-blur-md border-t border-slate-200/80 shadow-[0_-4px_20px_-10px_rgba(15,23,42,0.12)] grid grid-cols-5 px-1 pt-1 pb-[max(0.25rem,env(safe-area-inset-bottom))]"
      >
        {navItems.map(item => {
          const isActive = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setTab(item.id);
                if (item.id === 'home') { loadDashboard(true); refreshFolderPrefs(); }
                if (item.id === 'docs' || item.id === 'profile') refreshFolderPrefs();
                if (item.id === 'daily') { refreshFolderPrefs(); loadDaily(dailyDate); }
              }}
              className={`relative flex flex-col items-center justify-center gap-0.5 py-1 rounded-xl text-[10px] transition-colors ${
                isActive ? 'text-blue-950 font-semibold' : 'text-slate-500 font-medium active:bg-slate-100'
              }`}
            >
              <span className={`relative inline-flex items-center justify-center w-11 h-7 rounded-full transition-colors duration-150 ${
                isActive ? 'bg-blue-50 text-blue-900 ring-1 ring-inset ring-blue-200/70' : 'text-slate-500'
              }`}>
                {item.icon}
                {item.badge > 0 && (
                  <span className={`absolute -top-1 right-0.5 min-w-[16px] h-4 px-1 rounded-full text-white text-[9px] font-bold grid place-items-center tabular-nums shadow-xs ring-2 ring-white ${
                    item.badgeTone === 'amber' ? 'bg-amber-600' : 'bg-emerald-600'
                  }`}>
                    {item.badge > 99 ? '99+' : fmtNum(item.badge)}
                  </span>
                )}
              </span>
              <span className="truncate max-w-full px-0.5 leading-tight">{item.label}</span>
            </button>
          );
        })}
      </nav>
      </div>


      {profilePadOpen && (
        <SignatureModal
          onSave={handleAddProfileSig}
          onClose={() => {
            setProfilePadOpen(false);
            setProfilePadSlot(null);
          }}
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

      {pinManage && (() => {
        const q = pinQuery.trim().toLowerCase();
        const filteredPins = q
          ? pinnedItems.filter(p =>
              String(p.name || '').toLowerCase().includes(q) ||
              String(p.path || '').toLowerCase().includes(q)
            )
          : pinnedItems;
        const statusLabelMap = Object.fromEntries(STATUS_OPTIONS.map(s => [s.id, s.label]));
        const isEditing = pinEditMode && pinnedItems.length > 0;
        const pinIdSet = new Set(pinnedItems.map(p => p.id));
        const selectedSet = new Set(pinSelectedIds.filter(id => pinIdSet.has(id)));
        const selectedCount = selectedSet.size;
        const visibleIds = filteredPins.map(p => p.id);
        const visibleSelectedCount = visibleIds.filter(id => selectedSet.has(id)).length;
        const allVisibleSelected = visibleIds.length > 0 && visibleSelectedCount === visibleIds.length;
        const someVisibleSelected = visibleSelectedCount > 0 && !allVisibleSelected;

        const exitEditMode = () => {
          setPinEditMode(false);
          setPinSelectedIds([]);
          setPinBatchConfirm(false);
          setPinClearConfirm(false);
        };

        const toggleSelectPin = (id: string) => {
          setPinClearConfirm(false);
          setPinBatchConfirm(false);
          setPinSelectedIds(prev => {
            const clean = prev.filter(x => pinIdSet.has(x));
            return clean.includes(id) ? clean.filter(x => x !== id) : [...clean, id];
          });
        };

        const toggleSelectAllVisible = () => {
          setPinClearConfirm(false);
          setPinBatchConfirm(false);
          if (allVisibleSelected) {
            setPinSelectedIds(prev => prev.filter(id => !visibleIds.includes(id)));
          } else {
            setPinSelectedIds(prev => {
              const next = new Set(prev.filter(x => pinIdSet.has(x)));
              visibleIds.forEach(id => next.add(id));
              return [...next];
            });
          }
        };

        const executeBatchUnpin = () => {
          const removeSet = new Set(selectedSet);
          const count = removeSet.size;
          if (!count) return;
          const remaining = pinnedItems.filter(p => !removeSet.has(p.id));
          persistPins(remaining);
          setPinSelectedIds([]);
          setPinBatchConfirm(false);
          if (!remaining.length) setPinEditMode(false);
          setMsg(`เลิกปักหมุด ${count} โฟลเดอร์แล้ว`);
          setTimeout(() => setMsg(''), 2000);
        };

        return (
          <div
            className="fixed inset-0 z-40 bg-slate-900/45 backdrop-blur-sm grid place-items-center p-3 sm:p-4"
            onClick={closePinManager}
          >
            <div
              className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-md max-h-[82dvh] flex flex-col overflow-hidden"
              onClick={e => e.stopPropagation()}
            >
              {/* Header */}
              <div className="shrink-0 px-4 py-3 border-b border-slate-100 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-amber-500 inline-flex items-center shrink-0">
                    <PinIcon filled />
                  </span>
                  <h2 className="font-bold text-sm sm:text-base text-slate-900 truncate">
                    {isEditing ? 'แก้ไขรายการปักหมุด' : 'จัดการโฟลเดอร์ที่ปักหมุด'}
                  </h2>
                  <span className="shrink-0 rounded-md bg-slate-100 px-1.5 py-px text-[11px] font-semibold text-slate-600 tabular-nums">
                    {pinnedItems.length}
                  </span>
                </div>
                <div className="shrink-0 flex items-center gap-1">
                  {pinnedItems.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        if (isEditing) exitEditMode();
                        else {
                          setPinClearConfirm(false);
                          setPinBatchConfirm(false);
                          setPinSelectedIds([]);
                          setPinEditMode(true);
                        }
                      }}
                      className={`h-7 px-2.5 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap ${
                        isEditing
                          ? 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                          : 'text-blue-900 bg-blue-50 hover:bg-blue-100/80 border border-blue-200/70'
                      }`}
                    >
                      {isEditing ? 'ยกเลิก' : 'แก้ไข'}
                    </button>
                  )}
                  <button
                    type="button"
                    aria-label="ปิดหน้าต่าง"
                    onClick={closePinManager}
                    className="w-7 h-7 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 grid place-items-center text-lg leading-none shrink-0"
                  >
                    ×
                  </button>
                </div>
              </div>

              {/* Search (when >5) & Select All toolbar (only in Edit mode) */}
              {(pinnedItems.length > 5 || isEditing) && (
                <div className="shrink-0 px-4 py-2 border-b border-slate-100 bg-slate-50/50 space-y-2">
                  {pinnedItems.length > 5 && (
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none">
                        <SearchIcon />
                      </span>
                      <input
                        type="text"
                        value={pinQuery}
                        onChange={e => { setPinQuery(e.target.value); setPinBatchConfirm(false); setPinClearConfirm(false); }}
                        placeholder="ค้นหาชื่อโฟลเดอร์..."
                        className="w-full h-9 pl-9 pr-3 rounded-xl border border-slate-200 bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-800/20 focus:border-blue-800"
                      />
                    </div>
                  )}
                  {isEditing && (
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        disabled={filteredPins.length === 0}
                        onClick={toggleSelectAllVisible}
                        className="inline-flex items-center gap-2 text-[11px] font-semibold text-slate-700 hover:text-blue-900 disabled:opacity-40 transition-colors"
                      >
                        <SelectBox checked={allVisibleSelected} indeterminate={someVisibleSelected} />
                        <span>{allVisibleSelected ? 'ยกเลิกเลือกทั้งหมด' : 'เลือกทั้งหมด'}</span>
                      </button>
                      <span className="text-[10px] font-semibold text-slate-500 tabular-nums">
                        {selectedCount > 0 ? `เลือกแล้ว ${selectedCount} / ${pinnedItems.length}` : 'ยังไม่ได้เลือก'}
                      </span>
                    </div>
                  )}
                </div>
              )}

              {/* List */}
              <div className="flex-1 min-h-0 overflow-y-auto thin-scroll divide-y divide-slate-100">
                {filteredPins.length > 0 ? filteredPins.map(p => {
                  const stLabel = p.status && p.status !== 'all' ? statusLabelMap[p.status] : '';
                  const isChecked = isEditing && selectedSet.has(p.id);
                  return (
                    <div
                      key={p.id}
                      className={`px-4 py-2.5 flex items-center gap-2.5 transition-colors ${
                        isChecked ? 'bg-blue-50/55 hover:bg-blue-50/80' : 'hover:bg-slate-50/80'
                      }`}
                    >
                      {isEditing && (
                        <button
                          type="button"
                          role="checkbox"
                          aria-checked={isChecked}
                          aria-label={`เลือก ${p.name}`}
                          onClick={() => toggleSelectPin(p.id)}
                          className="group inline-flex items-center justify-center shrink-0 rounded-[5px] focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-700/40"
                        >
                          <SelectBox checked={isChecked} />
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          if (isEditing) toggleSelectPin(p.id);
                          else { openPinned(p); closePinManager(); }
                        }}
                        className="flex-1 min-w-0 text-left flex items-start gap-2.5"
                      >
                        <span className="mt-0.5 shrink-0">
                          <FolderIcon />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-semibold text-slate-800 leading-snug break-words flex items-center gap-1.5 flex-wrap">
                            <span>{p.name}</span>
                            {isPathHiddenByRules(p.id, normFolderPath([p.path, p.name].filter(Boolean).join('/'))) && (
                              <span className="inline-flex items-center gap-0.5 rounded bg-slate-100 border border-slate-200 px-1 py-px text-[9px] font-semibold text-slate-500">
                                <EyeOffIcon className="w-2.5 h-2.5" />
                                <span>ซ่อนอยู่</span>
                              </span>
                            )}
                            {!isPathHiddenByRules(p.id, normFolderPath([p.path, p.name].filter(Boolean).join('/'))) &&
                              isPathReadOnlyByRules(p.id, normFolderPath([p.path, p.name].filter(Boolean).join('/'))) && (
                              <span className="inline-flex items-center rounded bg-amber-50 border border-amber-200/90 px-1 py-px text-[9px] font-semibold text-amber-800">
                                อ่าน
                              </span>
                            )}
                          </p>
                          {(p.path || stLabel) && (
                            <p className="text-[10px] text-slate-400 leading-tight mt-0.5 truncate">
                              {p.path}{p.path && stLabel ? ' · ' : ''}{stLabel ? `มุมมอง: ${stLabel}` : ''}
                            </p>
                          )}
                        </div>
                      </button>

                      {!isEditing && (
                        <button
                          type="button"
                          onClick={() => { openPinned(p); closePinManager(); }}
                          className="shrink-0 h-7 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-blue-50 hover:border-blue-200 hover:text-blue-900 text-[11px] font-semibold text-slate-700 transition-colors"
                        >
                          เปิด
                        </button>
                      )}
                    </div>
                  );
                }) : (
                  <div className="p-8 text-center space-y-1">
                    <p className="text-xs font-medium text-slate-500">
                      {pinnedItems.length ? 'ไม่พบโฟลเดอร์ที่ค้นหา' : 'ยังไม่มีโฟลเดอร์ที่ปักหมุด'}
                    </p>
                  </div>
                )}
              </div>

              {/* Footer */}
              <div className="shrink-0 px-4 py-2.5 border-t border-slate-100 bg-slate-50/50 flex items-center justify-between gap-2">
                {isEditing ? (
                  pinBatchConfirm && selectedCount > 0 ? (
                    <div className="flex-1 flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-rose-700">
                        ยืนยันเลิกปัก {selectedCount} รายการ?
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => setPinBatchConfirm(false)}
                          className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-medium text-slate-700"
                        >
                          ยกเลิก
                        </button>
                        <button
                          type="button"
                          onClick={executeBatchUnpin}
                          className="h-8 px-3 rounded-lg bg-rose-600 hover:bg-rose-700 text-[11px] font-semibold text-white"
                        >
                          ยืนยันเลิกปัก
                        </button>
                      </div>
                    </div>
                  ) : pinClearConfirm ? (
                    <div className="flex-1 flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-rose-700">
                        ยืนยันล้างทั้งหมด {pinnedItems.length} รายการ?
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => setPinClearConfirm(false)}
                          className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-medium text-slate-700"
                        >
                          ยกเลิก
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            persistPins([]);
                            closePinManager();
                            setMsg('ล้างโฟลเดอร์ที่ปักหมุดทั้งหมดแล้ว');
                          }}
                          className="h-8 px-3 rounded-lg bg-rose-600 hover:bg-rose-700 text-[11px] font-semibold text-white"
                        >
                          ยืนยันล้าง
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => { setPinBatchConfirm(false); setPinClearConfirm(true); }}
                        className="h-8 px-2.5 rounded-lg text-[11px] font-medium text-rose-600 hover:bg-rose-50 transition-colors whitespace-nowrap"
                      >
                        ล้างทั้งหมด
                      </button>
                      <button
                        type="button"
                        disabled={selectedCount === 0}
                        onClick={() => { setPinClearConfirm(false); setPinBatchConfirm(true); }}
                        className="h-8 px-3.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-40 disabled:hover:bg-rose-600 text-white text-xs font-semibold tabular-nums transition-colors whitespace-nowrap"
                      >
                        {selectedCount > 0 ? `เลิกปักที่เลือก (${selectedCount})` : 'เลิกปักที่เลือก'}
                      </button>
                    </>
                  )
                ) : (
                  <>
                    <span className="text-[10px] text-slate-400">
                      {pinnedItems.length > 0 ? 'กด "แก้ไข" เพื่อเลือกเลิกปัก' : ''}
                    </span>
                    <button
                      type="button"
                      onClick={closePinManager}
                      className="h-8 px-4 rounded-xl bg-blue-900 hover:bg-blue-950 text-white text-xs font-semibold"
                    >
                      เสร็จสิ้น
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {unpinTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-sm grid place-items-center p-4"
          onClick={() => setUnpinTarget(null)}
        >
          <div
            className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-sm p-5 space-y-4"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-amber-50 border border-amber-200/80 text-amber-600 grid place-items-center shrink-0">
                <PinIcon filled />
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                <h2 className="font-bold text-sm sm:text-base text-slate-900">ยืนยันเลิกปักหมุด?</h2>
                <p className="text-xs text-slate-600 leading-relaxed break-words">
                  ต้องการนำโฟลเดอร์ <span className="font-semibold text-slate-900">"{unpinTarget.name}"</span> ออกจากรายการปักหมุดหรือไม่
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setUnpinTarget(null)}
                className="h-9 px-3.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                onClick={() => {
                  executeUnpin(unpinTarget);
                  setUnpinTarget(null);
                }}
                className="h-9 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-xs font-semibold text-white"
              >
                เลิกปักหมุด
              </button>
            </div>
          </div>
        </div>
      )}

      {folderPickerOpen && (() => {
        const qNorm = folderPickerQuery.trim().toLowerCase();
        const shownFolders = qNorm
          ? folderPickerFolders.filter(f => f.name.toLowerCase().includes(qNorm))
          : folderPickerFolders;
        const parentSegs = folderPickerBreadcrumbs.slice(1).map(b => b.name);
        return (
          <div
            className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-sm grid place-items-center p-3 sm:p-4"
            onClick={() => setFolderPickerOpen(false)}
          >
            <div
              className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-xl h-[min(84dvh,600px)] flex flex-col overflow-hidden"
              onClick={e => e.stopPropagation()}
            >
              {/* Header */}
              <div className="shrink-0 px-4 py-3 border-b border-slate-100 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-7 h-7 rounded-lg bg-blue-50 text-blue-900 grid place-items-center shrink-0">
                    <LockIcon className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <h2 className="font-bold text-sm sm:text-base text-slate-900 truncate">จัดการโฟลเดอร์ส่วนกลาง</h2>
                    <p className="text-[10.5px] text-slate-500 truncate tabular-nums">
                      มีผลกับทุกคน · อ่าน {readOnlyFolders.length} · ซ่อน {hiddenFolders.length}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  aria-label="ปิดหน้าต่าง"
                  onClick={() => setFolderPickerOpen(false)}
                  className="w-7 h-7 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 grid place-items-center text-lg leading-none shrink-0"
                >
                  ×
                </button>
              </div>

              {/* Breadcrumbs + Search */}
              <div className="shrink-0 px-4 py-2 border-b border-slate-100 bg-slate-50/60 space-y-2">
                <div className="h-6 flex items-center gap-1 overflow-x-auto thin-scroll text-[11px]">
                  {folderPickerBreadcrumbs.length > 0 ? folderPickerBreadcrumbs.map((b, i) => {
                    const isLast = i === folderPickerBreadcrumbs.length - 1;
                    return (
                      <span key={b.id} className="inline-flex items-center gap-1 shrink-0">
                        {i > 0 && <ChevronRight />}
                        <button
                          type="button"
                          onClick={() => !isLast && loadFolderPicker(i === 0 ? '' : b.id)}
                          className={`rounded px-1.5 h-6 whitespace-nowrap ${
                            isLast ? 'bg-white border border-slate-200 text-blue-950 font-semibold cursor-default' : 'text-slate-500 hover:text-blue-900 hover:bg-white'
                          }`}
                        >
                          {b.name}
                        </button>
                      </span>
                    );
                  }) : (
                    <span className="text-slate-400 px-1">PDF</span>
                  )}
                </div>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none">
                    <SearchIcon />
                  </span>
                  <input
                    type="text"
                    value={folderPickerQuery}
                    onChange={e => setFolderPickerQuery(e.target.value)}
                    placeholder="ค้นหาโฟลเดอร์ในระดับนี้..."
                    className="w-full h-8.5 pl-9 pr-3 rounded-xl border border-slate-200 bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-800/20 focus:border-blue-800"
                  />
                </div>
              </div>

              {/* List */}
              <div className="flex-1 min-h-0 overflow-y-auto thin-scroll divide-y divide-slate-100">
                {folderPickerLoading ? (
                  <div className="p-8 flex items-center justify-center gap-2 text-xs text-slate-500">
                    <RefreshIcon spin />
                    <span>กำลังโหลดรายชื่อโฟลเดอร์…</span>
                  </div>
                ) : folderPickerError ? (
                  <div className="p-6 text-center space-y-2">
                    <p className="text-xs text-rose-600">{folderPickerError}</p>
                    <button
                      type="button"
                      onClick={() => loadFolderPicker(folderPickerBreadcrumbs[folderPickerBreadcrumbs.length - 1]?.id || '')}
                      className="h-8 px-3 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      ลองใหม่
                    </button>
                  </div>
                ) : shownFolders.length > 0 ? (
                  shownFolders.map(f => {
                    const fullPath = normFolderPath([...parentSegs, f.name].join('/'));
                    const isLegacyLocked = lockedFolder?.id === f.id || !!(lockedFolder?.path && lockedFolder.path === fullPath);
                    const isHidden = hiddenFolders.some(h => h.id === f.id || (h.path && h.path === fullPath));
                    const isReadOnly = !isHidden && readOnlyFolders.some(r => r.id === f.id || (r.path && r.path === fullPath));
                    const stripHidden = hiddenFolders.filter(h => h.id !== f.id && h.path !== fullPath);
                    const stripReadOnly = readOnlyFolders.filter(r => r.id !== f.id && r.path !== fullPath);
                    const entry = { id: f.id, name: f.name, path: fullPath };
                    const setWriteMode = (nextWrite: boolean) => {
                      if (isHidden) return;
                      if (nextWrite && isReadOnly) {
                        persistFolderPrefs(lockedFolder, stripHidden, stripReadOnly, `ตั้งค่า "${f.name}" เป็นเขียนแล้ว`);
                      } else if (!nextWrite && !isReadOnly) {
                        persistFolderPrefs(lockedFolder, stripHidden, [...stripReadOnly, entry], `ตั้งค่า "${f.name}" เป็นอ่านอย่างเดียว (ไม่ต้องเซ็น)`);
                      }
                    };
                    const setVisible = (nextVisible: boolean) => {
                      const nextLock = !nextVisible && isLegacyLocked ? null : lockedFolder;
                      if (nextVisible && isHidden) {
                        persistFolderPrefs(nextLock, stripHidden, stripReadOnly, `แสดง "${f.name}" แล้ว`);
                      } else if (!nextVisible && !isHidden) {
                        persistFolderPrefs(nextLock, [...stripHidden, entry], stripReadOnly, `ซ่อน "${f.name}" แล้ว`);
                      }
                    };
                    return (
                      <div
                        key={f.id}
                        className={`px-3.5 py-2 flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2 transition-colors ${
                          isHidden
                            ? 'bg-rose-50/35'
                            : isReadOnly
                              ? 'bg-amber-50/40'
                              : 'hover:bg-slate-50/80'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => loadFolderPicker(f.id)}
                          className="w-full sm:flex-1 min-w-0 text-left flex items-center gap-2 py-0.5"
                          title={`เปิดดูโฟลเดอร์ย่อยใน ${f.name}`}
                        >
                          <FolderIcon />
                          <div className="min-w-0 flex-1">
                            <p className={`text-xs font-semibold truncate ${isHidden ? 'text-slate-400 line-through' : 'text-slate-800'}`}>
                              {f.name}
                            </p>
                          </div>
                          <ChevronRight />
                        </button>
                        <div className="shrink-0 flex items-center justify-end gap-1.5 pl-6 sm:pl-0">
                          <div
                            role="group"
                            aria-label={`โหมดการเซ็น ${f.name}`}
                            className={`inline-flex items-center p-0.5 rounded-lg bg-slate-100 border border-slate-200/80 ${isHidden ? 'opacity-40' : ''}`}
                          >
                            <button
                              type="button"
                              disabled={folderPrefsSaving || isHidden}
                              onClick={() => setWriteMode(true)}
                              title="เขียน (เซ็นได้และถูกดึงรอตรวจ)"
                              className={`h-6 w-12 rounded-md text-[10.5px] font-semibold whitespace-nowrap disabled:cursor-not-allowed transition-colors ${
                                !isHidden && !isReadOnly
                                  ? 'bg-emerald-600 text-white shadow-2xs'
                                  : 'text-slate-600 hover:text-emerald-700'
                              }`}
                            >
                              เขียน
                            </button>
                            <button
                              type="button"
                              disabled={folderPrefsSaving || isHidden}
                              onClick={() => setWriteMode(false)}
                              title="อ่านอย่างเดียว (ไม่ต้องเซ็นและไม่ถูกดึงรอตรวจ)"
                              className={`h-6 w-12 rounded-md text-[10.5px] font-semibold whitespace-nowrap disabled:cursor-not-allowed transition-colors ${
                                !isHidden && isReadOnly
                                  ? 'bg-amber-500 text-white shadow-2xs'
                                  : 'text-slate-600 hover:text-amber-700'
                              }`}
                            >
                              อ่าน
                            </button>
                          </div>
                          <div
                            role="group"
                            aria-label={`การแสดงผล ${f.name}`}
                            className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 border border-slate-200/80"
                          >
                            <button
                              type="button"
                              disabled={folderPrefsSaving}
                              onClick={() => setVisible(true)}
                              title="แสดงโฟลเดอร์นี้"
                              className={`h-6 w-12 rounded-md text-[10.5px] font-semibold whitespace-nowrap disabled:opacity-40 transition-colors ${
                                !isHidden
                                  ? 'bg-blue-900 text-white shadow-2xs'
                                  : 'text-slate-600 hover:text-blue-900'
                              }`}
                            >
                              แสดง
                            </button>
                            <button
                              type="button"
                              disabled={folderPrefsSaving}
                              onClick={() => setVisible(false)}
                              title="ซ่อนโฟลเดอร์นี้จากผู้ใช้ทั่วไป"
                              className={`h-6 w-12 rounded-md text-[10.5px] font-semibold whitespace-nowrap disabled:opacity-40 transition-colors ${
                                isHidden
                                  ? 'bg-rose-600 text-white shadow-2xs'
                                  : 'text-slate-600 hover:text-rose-700'
                              }`}
                            >
                              ซ่อน
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <div className="p-8 text-center text-xs text-slate-400">
                    {folderPickerQuery ? 'ไม่พบโฟลเดอร์ที่ค้นหา' : 'ไม่มีโฟลเดอร์ย่อยในระดับนี้'}
                  </div>
                )}
              </div>

              {/* Footer */}
              <div className="shrink-0 px-4 py-2.5 border-t border-slate-100 bg-slate-50/70 space-y-2">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-1 text-[10.5px] leading-snug text-slate-600">
                  <div className="flex items-start gap-1.5">
                    <span className="mt-1 w-2 h-2 rounded-full bg-emerald-600 shrink-0" aria-hidden="true" />
                    <span><strong className="text-slate-800">เขียน</strong>: เซ็นได้ นับยอด และถูกดึงรอตรวจ</span>
                  </div>
                  <div className="flex items-start gap-1.5">
                    <span className="mt-1 w-2 h-2 rounded-full bg-amber-500 shrink-0" aria-hidden="true" />
                    <span><strong className="text-slate-800">อ่าน</strong>: ดูได้ ไม่ต้องเซ็น และไม่ถูกดึงรอตรวจ</span>
                  </div>
                  <div className="flex items-start gap-1.5">
                    <span className="mt-1 w-2 h-2 rounded-full bg-blue-900 shrink-0" aria-hidden="true" />
                    <span><strong className="text-slate-800">แสดง</strong>: แสดงให้ทุกคนเห็นในเอกสาร/รายวัน</span>
                  </div>
                  <div className="flex items-start gap-1.5">
                    <span className="mt-1 w-2 h-2 rounded-full bg-rose-600 shrink-0" aria-hidden="true" />
                    <span><strong className="text-slate-800">ซ่อน</strong>: ซ่อนจากทุกคน และไม่ถูกดึงรอตรวจ</span>
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-200/70">
                  <span className="text-[10px] text-slate-500">
                    มีผลกับทุกคนและโฟลเดอร์ย่อยข้างในทันที · แตะชื่อโฟลเดอร์เพื่อเปิดดูด้านใน
                  </span>
                  <button
                    type="button"
                    onClick={() => setFolderPickerOpen(false)}
                    className="shrink-0 h-8 px-4 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-xs font-semibold transition-colors"
                  >
                    เสร็จสิ้น
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {adminModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-sm grid place-items-center p-4"
          onClick={closeAdminModal}
        >
          <form
            onSubmit={submitAdminPasscode}
            onClick={e => e.stopPropagation()}
            className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-xs p-4 sm:p-5 space-y-3"
          >
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-blue-50 border border-blue-200/80 text-blue-900 grid place-items-center shrink-0">
                <LockIcon className="w-4 h-4" />
              </div>
              <h2 className="font-bold text-sm sm:text-base text-slate-900">
                {adminConfigured ? 'ใส่รหัสผ่าน' : 'ตั้งรหัสผ่าน'}
              </h2>
            </div>

            <div className="space-y-2">
              <input
                type="password"
                autoFocus
                autoComplete="off"
                aria-label="รหัสผ่าน"
                className={fieldCls}
                placeholder="รหัสผ่าน"
                value={adminPasscodeInput}
                onChange={e => setAdminPasscodeInput(e.target.value)}
              />

              {!adminConfigured && (
                <input
                  type="password"
                  autoComplete="off"
                  aria-label="ยืนยันรหัสผ่าน"
                  className={fieldCls}
                  placeholder="ยืนยันรหัสผ่าน"
                  value={adminPasscodeConfirm}
                  onChange={e => setAdminPasscodeConfirm(e.target.value)}
                />
              )}

              {adminModalError && (
                <p role="alert" className="text-xs font-medium text-rose-700 bg-rose-50 border border-rose-100 rounded-xl px-3 py-2">
                  {adminModalError}
                </p>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-0.5">
              <button
                type="button"
                onClick={closeAdminModal}
                disabled={adminBusy}
                className={ghostBtn + ' h-9 px-3.5 text-xs'}
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                disabled={adminBusy}
                className={primaryBtn + ' h-9 px-4 text-xs'}
              >
                {adminBusy ? 'กำลังตรวจสอบ…' : 'ยืนยัน'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
