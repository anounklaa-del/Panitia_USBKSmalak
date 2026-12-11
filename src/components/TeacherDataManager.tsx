import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  BookOpen,
  Briefcase,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  CloudUpload,
  Download,
  Eye,
  GraduationCap,
  Home,
  Info,
  Pencil,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import type { ProctorRecord } from '../data/proctorData';
import {
  downloadTeachersCsvTemplate,
  exportTeachersExcelCsv,
  parseTeachersCsv,
  TEACHER_EMPLOYMENT_OPTIONS,
  TEACHER_ROLES,
  TEACHER_STATUS_OPTIONS,
  TEACHERS_MASTER,
  type TeacherActiveStatus,
  type TeacherEmploymentStatus,
  type TeacherGender,
  type TeacherRecord,
  type TeacherRole,
} from '../data/teacherData';
import type { MainWorkspaceTab } from '../types/prepress';
import { isTeacherEligibleForProctor } from '../utils/proctorStore';
import { CommitteeAvatar } from './CommitteeAvatars';

interface TeacherDataManagerProps {
  teachers: TeacherRecord[];
  proctors?: ProctorRecord[];
  onAddTeacher: (record: TeacherRecord) => void;
  onUpdateTeacher: (id: string, updated: TeacherRecord) => void;
  onDeleteTeacher: (id: string) => void;
  onDeleteTeachers: (ids: string[]) => void;
  onDeleteAllTeachers: () => void;
  onResetTeachers: () => void;
  onImportTeachers: (records: TeacherRecord[], mode: 'append' | 'replace') => void;
  onPrintRoster: () => void;
  onNavigateTab: (tab: MainWorkspaceTab) => void;
}

type ActiveModal =
  | null
  | { type: 'form'; editing?: TeacherRecord }
  | { type: 'detail'; teacher: TeacherRecord }
  | { type: 'import' }
  | { type: 'markDelete' }
  | { type: 'confirmDeleteOne'; teacher: TeacherRecord }
  | { type: 'confirmDeleteAll' }
  | { type: 'confirmReset' };

const PAGE_SIZE = 10;

const EMPLOYMENT_BADGE: Record<TeacherEmploymentStatus, string> = {
  PNS: 'bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]',
  PPPK: 'bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]',
  'GTT / Honorer': 'bg-[#FFF7ED] text-[#C2410C] border-[#FED7AA]',
  'P3K Paruh Waktu': 'bg-[#F5F3FF] text-[#6D28D9] border-[#DDD6FE]',
};

const EMPLOYMENT_BAR_COLORS: Record<TeacherEmploymentStatus, string> = {
  PNS: '#2563EB',
  PPPK: '#10B981',
  'GTT / Honorer': '#F97316',
  'P3K Paruh Waktu': '#8B5CF6',
};

function getPageWindow(current: number, total: number, maxVisible = 5): number[] {
  if (total <= maxVisible) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  const half = Math.floor(maxVisible / 2);
  let start = Math.max(1, current - half);
  let end = start + maxVisible - 1;
  if (end > total) {
    end = total;
    start = Math.max(1, end - maxVisible + 1);
  }
  const pages: number[] = [];
  for (let p = start; p <= end; p += 1) pages.push(p);
  return pages;
}

export const TeacherDataManager: React.FC<TeacherDataManagerProps> = ({
  teachers,
  proctors = [],
  onAddTeacher,
  onUpdateTeacher,
  onDeleteTeacher,
  onDeleteTeachers,
  onDeleteAllTeachers,
  onResetTeachers,
  onImportTeachers,
  onPrintRoster,
  onNavigateTab,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [filterEmployment, setFilterEmployment] = useState<string>('');
  const [filterRole, setFilterRole] = useState<string>('');
  const [filterStatus, setFilterStatus] = useState<string>('');
  const [filterProctorRole, setFilterProctorRole] = useState<'' | 'pengawas' | 'non_pengawas'>('');
  const [currentPage, setCurrentPage] = useState(1);

  // Selection & dropdown menu state
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [manageMenuOpen, setManageMenuOpen] = useState(false);
  const [markSearch, setMarkSearch] = useState('');
  const [markSelectedIds, setMarkSelectedIds] = useState<Set<string>>(() => new Set());
  const [markConfirmBulk, setMarkConfirmBulk] = useState(false);

  // Modal & notice state
  const [modal, setModal] = useState<ActiveModal>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [importMode, setImportMode] = useState<'append' | 'replace'>('append');
  const [importError, setImportError] = useState<string | null>(null);

  // Add/Edit form fields
  const [formNama, setFormNama] = useState('');
  const [formNip, setFormNip] = useState('');
  const [formNuptk, setFormNuptk] = useState('');
  const [formGender, setFormGender] = useState<TeacherGender>('L');
  const [formJabatan, setFormJabatan] = useState<TeacherRole>('Guru Mata Pelajaran');
  const [formMapel, setFormMapel] = useState('');
  const [formTugasTambahan, setFormTugasTambahan] = useState('-');
  const [formKepegawaian, setFormKepegawaian] = useState<TeacherEmploymentStatus>('PNS');
  const [formGolongan, setFormGolongan] = useState('III/c');
  const [formPendidikan, setFormPendidikan] = useState('S1');
  const [formStatus, setFormStatus] = useState<TeacherActiveStatus>('Aktif');
  const [formError, setFormError] = useState<string | null>(null);

  const flashNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => {
      setNotice((cur) => (cur === msg ? null : cur));
    }, 4500);
  };

  const proctorForTeacherMap = useMemo(() => {
    const byTeacherId = new Map<string, ProctorRecord>();
    const byNip = new Map<string, ProctorRecord>();
    const byName = new Map<string, ProctorRecord>();
    for (const p of proctors) {
      if (p.teacherId) byTeacherId.set(p.teacherId, p);
      const nipClean = (p.nip ?? '').trim().replace(/\s+/g, '');
      if (nipClean && nipClean !== '-') byNip.set(nipClean, p);
      const nameNorm = p.nama.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (nameNorm && !byName.has(nameNorm)) byName.set(nameNorm, p);
    }

    const result = new Map<string, ProctorRecord>();
    for (const t of teachers) {
      if (!isTeacherEligibleForProctor(t)) continue;
      const nipClean = t.nip.trim().replace(/\s+/g, '');
      const nameNorm = t.nama.toLowerCase().replace(/[^a-z0-9]/g, '');
      const matched =
        byTeacherId.get(t.id) ??
        (nipClean && nipClean !== '-' ? byNip.get(nipClean) : undefined) ??
        byName.get(nameNorm);
      if (matched) result.set(t.id, matched);
    }
    return result;
  }, [teachers, proctors]);

  const sortedTeachers = useMemo(
    () =>
      [...teachers].sort(
        (a, b) => a.noUrut - b.noUrut || a.nama.localeCompare(b.nama, 'id'),
      ),
    [teachers],
  );

  const filteredTeachers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sortedTeachers.filter((t) => {
      if (filterEmployment && t.statusKepegawaian !== filterEmployment) return false;
      if (filterRole && t.jabatan !== filterRole) return false;
      if (filterStatus && t.status !== filterStatus) return false;
      if (filterProctorRole === 'pengawas' && !isTeacherEligibleForProctor(t)) return false;
      if (filterProctorRole === 'non_pengawas' && isTeacherEligibleForProctor(t)) return false;
      if (q) {
        const linked = proctorForTeacherMap.get(t.id);
        const hit =
          t.nama.toLowerCase().includes(q) ||
          t.nip.toLowerCase().includes(q) ||
          t.nuptk.toLowerCase().includes(q) ||
          t.mataPelajaran.toLowerCase().includes(q) ||
          t.jabatan.toLowerCase().includes(q) ||
          t.tugasTambahan.toLowerCase().includes(q) ||
          (linked ? `kode ${String(linked.code).padStart(2, '0')} kode ${linked.code}`.includes(q) : false);
        if (!hit) return false;
      }
      return true;
    });
  }, [
    sortedTeachers,
    searchQuery,
    filterEmployment,
    filterRole,
    filterStatus,
    filterProctorRole,
    proctorForTeacherMap,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredTeachers.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const startIdx = (safePage - 1) * PAGE_SIZE;
  const pagedTeachers = filteredTeachers.slice(startIdx, startIdx + PAGE_SIZE);
  const showingFrom = filteredTeachers.length === 0 ? 0 : startIdx + 1;
  const showingTo = Math.min(filteredTeachers.length, startIdx + PAGE_SIZE);
  const pageNumbers = getPageWindow(safePage, totalPages, 5);

  // Clean selection IDs against current teacher IDs
  const validTeacherIds = useMemo(() => new Set(teachers.map((t) => t.id)), [teachers]);
  const validSelectedIds = useMemo(() => {
    const next = new Set<string>();
    for (const id of selectedIds) {
      if (validTeacherIds.has(id)) next.add(id);
    }
    return next;
  }, [selectedIds, validTeacherIds]);

  const pageIds = pagedTeachers.map((t) => t.id);
  const allPageChecked = pageIds.length > 0 && pageIds.every((id) => validSelectedIds.has(id));

  const toggleTeacherIds = (ids: string[]) => {
    if (ids.length === 0) return;
    setSelectedIds((prev) => {
      const next = new Set(prev);
      const everySelected = ids.every((id) => next.has(id));
      if (everySelected) {
        for (const id of ids) next.delete(id);
      } else {
        for (const id of ids) next.add(id);
      }
      return next;
    });
  };

  // KPI stats
  const stats = useMemo(() => {
    let male = 0;
    let female = 0;
    let active = 0;
    let pns = 0;
    let pppk = 0;
    let honorer = 0;
    let p3kParuh = 0;
    let s2 = 0;

    for (const t of teachers) {
      if (t.jenisKelamin === 'L') male += 1;
      else female += 1;
      if (t.status === 'Aktif') active += 1;
      if (t.statusKepegawaian === 'PNS') pns += 1;
      else if (t.statusKepegawaian === 'PPPK') pppk += 1;
      else if (t.statusKepegawaian === 'GTT / Honorer') honorer += 1;
      else p3kParuh += 1;
      if (t.pendidikan.toUpperCase().includes('S2')) s2 += 1;
    }

    return {
      total: teachers.length,
      male,
      female,
      active,
      inactiveOrLeave: teachers.length - active,
      pns,
      pppk,
      asn: pns + pppk,
      honorer,
      p3kParuh,
      s2,
    };
  }, [teachers]);

  const markFilteredTeachers = useMemo(() => {
    const q = markSearch.trim().toLowerCase();
    if (!q) return sortedTeachers;
    return sortedTeachers.filter(
      (t) =>
        t.nama.toLowerCase().includes(q) ||
        t.nip.toLowerCase().includes(q) ||
        t.mataPelajaran.toLowerCase().includes(q) ||
        t.jabatan.toLowerCase().includes(q),
    );
  }, [sortedTeachers, markSearch]);

  const openMarkDeleteModal = () => {
    setManageMenuOpen(false);
    setMarkSearch('');
    setMarkSelectedIds(new Set(validSelectedIds));
    setMarkConfirmBulk(false);
    setModal({ type: 'markDelete' });
  };

  const openCreateModal = () => {
    setFormNama('');
    setFormNip('');
    setFormNuptk('');
    setFormGender('L');
    setFormJabatan('Guru Mata Pelajaran');
    setFormMapel('');
    setFormTugasTambahan('-');
    setFormKepegawaian('PNS');
    setFormGolongan('III/c');
    setFormPendidikan('S1');
    setFormStatus('Aktif');
    setFormError(null);
    setModal({ type: 'form' });
  };

  const openEditModal = (t: TeacherRecord) => {
    setFormNama(t.nama);
    setFormNip(t.nip);
    setFormNuptk(t.nuptk);
    setFormGender(t.jenisKelamin);
    setFormJabatan(t.jabatan);
    setFormMapel(t.mataPelajaran);
    setFormTugasTambahan(t.tugasTambahan);
    setFormKepegawaian(t.statusKepegawaian);
    setFormGolongan(t.golongan);
    setFormPendidikan(t.pendidikan);
    setFormStatus(t.status);
    setFormError(null);
    setModal({ type: 'form', editing: t });
  };

  const handleSaveForm = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanNama = formNama.trim();
    const cleanMapel = formMapel.trim();
    if (!cleanNama) {
      setFormError('Nama lengkap dan gelar guru wajib diisi.');
      return;
    }
    if (!cleanMapel) {
      setFormError('Mata pelajaran / bidang tugas wajib diisi.');
      return;
    }

    const cleanNip = formNip.trim() || '-';
    const cleanNuptk = formNuptk.trim() || '-';
    const cleanGol = formGolongan.trim() || (formKepegawaian === 'GTT / Honorer' ? '-' : 'III/c');
    const cleanTugas = formTugasTambahan.trim() || '-';

    if (modal?.type === 'form' && modal.editing) {
      onUpdateTeacher(modal.editing.id, {
        ...modal.editing,
        nama: cleanNama,
        nip: cleanNip,
        nuptk: cleanNuptk,
        jenisKelamin: formGender,
        jabatan: formJabatan,
        mataPelajaran: cleanMapel,
        tugasTambahan: cleanTugas,
        statusKepegawaian: formKepegawaian,
        golongan: cleanGol,
        pendidikan: formPendidikan.trim() || 'S1',
        status: formStatus,
      });
      flashNotice(`Data guru "${cleanNama}" berhasil diperbarui.`);
    } else {
      const nextUrut =
        teachers.reduce((max, t) => (t.noUrut > max ? t.noUrut : max), 0) + 1;
      const newRecord: TeacherRecord = {
        id: `guru-${Date.now()}`,
        noUrut: nextUrut,
        nama: cleanNama,
        nip: cleanNip,
        nuptk: cleanNuptk,
        jenisKelamin: formGender,
        jabatan: formJabatan,
        mataPelajaran: cleanMapel,
        tugasTambahan: cleanTugas,
        statusKepegawaian: formKepegawaian,
        golongan: cleanGol,
        pendidikan: formPendidikan.trim() || 'S1',
        status: formStatus,
        avatarVariant:
          formGender === 'P'
            ? nextUrut % 2 === 0
              ? 'sekretaris'
              : 'proktor'
            : nextUrut % 2 === 0
              ? 'ketua'
              : 'bendahara',
      };
      onAddTeacher(newRecord);
      flashNotice(`Guru baru "${cleanNama}" berhasil ditambahkan ke daftar sekolah.`);
    }
    setModal(null);
  };

  const cycleActiveStatus = (t: TeacherRecord) => {
    const order = TEACHER_STATUS_OPTIONS;
    const idx = order.indexOf(t.status);
    const nextStatus = order[(idx + 1) % order.length];
    onUpdateTeacher(t.id, { ...t, status: nextStatus });
  };

  const handleImportCsvFile = async (ev: React.ChangeEvent<HTMLInputElement>) => {
    const file = ev.target.files?.[0];
    if (!file) return;
    setImportError(null);
    try {
      const text = await file.text();
      const nextSeq =
        importMode === 'replace'
          ? 1
          : teachers.reduce((max, t) => (t.noUrut > max ? t.noUrut : max), 0) + 1;
      const parsed = parseTeachersCsv(text, nextSeq);
      if (parsed.length === 0) {
        setImportError('Tidak ditemukan baris data guru yang valid pada file CSV tersebut.');
        ev.target.value = '';
        return;
      }
      onImportTeachers(parsed, importMode);
      setModal(null);
      setCurrentPage(1);
      flashNotice(
        `${parsed.length} data guru berhasil ${
          importMode === 'replace' ? 'menggantikan daftar guru sebelumnya' : 'ditambahkan ke daftar guru'
        }.`,
      );
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Gagal membaca berkas CSV.');
    } finally {
      ev.target.value = '';
    }
  };

  const hasCustomData = useMemo(() => {
    if (teachers.length !== TEACHERS_MASTER.length) return true;
    return JSON.stringify(teachers) !== JSON.stringify(TEACHERS_MASTER);
  }, [teachers]);

  return (
    <div className="h-full overflow-y-auto bg-[#EBF1FA] p-4 lg:p-5">
      <div className="max-w-[1440px] mx-auto space-y-4">
        {/* Top Royal Blue Banner with Breadcrumb */}
        <section
          className="relative rounded-2xl overflow-hidden px-6 py-4 text-white shadow-[0_4px_16px_rgba(9,44,104,0.16)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
          style={{
            background: 'linear-gradient(95deg, #062458 0%, #0D3C8E 55%, #1553B8 100%)',
          }}
        >
          <svg
            viewBox="0 0 420 100"
            className="absolute right-0 top-0 h-full w-auto opacity-20 pointer-events-none"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <path d="M120,0 C190,45 270,15 420,80 L420,0 Z" fill="#60A5FA" />
            <path d="M210,100 C280,55 340,85 420,35 L420,100 Z" fill="#3B82F6" />
          </svg>

          <div className="relative z-10 flex items-center gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-white/12 border border-white/20 flex items-center justify-center shrink-0">
              <GraduationCap className="w-6 h-6 text-white" />
            </div>
            <div className="min-w-0">
              <h1 className="font-display font-extrabold text-xl sm:text-2xl leading-tight">
                Data Guru Sekolah
              </h1>
              <p className="text-xs sm:text-[13px] italic text-white/85 mt-0.5 truncate">
                Daftar lengkap tenaga pendidik yang bekerja dan bertugas di SMA Negeri 1 Alalak
              </p>
            </div>
          </div>

          <nav
            aria-label="Breadcrumb"
            className="relative z-10 flex items-center gap-1.5 text-xs text-white/85 shrink-0"
          >
            <button
              type="button"
              onClick={() => onNavigateTab('dashboard')}
              className="inline-flex items-center gap-1 hover:text-white transition-colors"
            >
              <Home className="w-3.5 h-3.5" />
              <span>Dashboard</span>
            </button>
            <ChevronRight className="w-3.5 h-3.5 text-white/60" />
            <span className="font-semibold text-white">Data Guru</span>
          </nav>
        </section>

        {/* Action Feedback Toast */}
        {notice && (
          <div className="rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] px-4 py-2.5 text-xs text-[#166534] font-semibold flex items-center justify-between gap-3 shadow-2xs">
            <span className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#16A34A] shrink-0" />
              {notice}
            </span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="text-[#166534]/70 hover:text-[#166534]"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* 4 Pastel KPI Summary Cards */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div
            className="rounded-2xl border border-[#C7DCFF] p-4 shadow-[0_2px_8px_rgba(15,23,42,0.04)] flex items-center justify-between gap-3"
            style={{ background: 'linear-gradient(180deg, #EDF4FF 0%, #DFECFF 100%)' }}
          >
            <div className="min-w-0">
              <div className="text-[11px] font-bold uppercase tracking-wide text-[#1E40AF]">
                Total Guru
              </div>
              <div className="font-display font-extrabold text-2xl text-[#0F172A] tabular-nums mt-0.5">
                {stats.total}
              </div>
              <div className="text-[11px] text-[#475569] mt-0.5 truncate">
                {stats.male} Laki-laki · {stats.female} Perempuan
              </div>
            </div>
            <div className="w-11 h-11 rounded-xl bg-[#2563EB] text-white flex items-center justify-center shrink-0 shadow-xs">
              <Users className="w-5 h-5" />
            </div>
          </div>

          <div
            className="rounded-2xl border border-[#BAEBD6] p-4 shadow-[0_2px_8px_rgba(15,23,42,0.04)] flex items-center justify-between gap-3"
            style={{ background: 'linear-gradient(180deg, #E8FAF3 0%, #D5F5E8 100%)' }}
          >
            <div className="min-w-0">
              <div className="text-[11px] font-bold uppercase tracking-wide text-[#047857]">
                Guru Aktif Mengajar
              </div>
              <div className="font-display font-extrabold text-2xl text-[#0F172A] tabular-nums mt-0.5">
                {stats.active}
              </div>
              <div className="text-[11px] text-[#475569] mt-0.5 truncate">
                {stats.inactiveOrLeave} Cuti / Nonaktif
              </div>
            </div>
            <div className="w-11 h-11 rounded-xl bg-[#10B981] text-white flex items-center justify-center shrink-0 shadow-xs">
              <UserCheck className="w-5 h-5" />
            </div>
          </div>

          <div
            className="rounded-2xl border border-[#DDD6FE] p-4 shadow-[0_2px_8px_rgba(15,23,42,0.04)] flex items-center justify-between gap-3"
            style={{ background: 'linear-gradient(180deg, #F3EEFF 0%, #E9E0FF 100%)' }}
          >
            <div className="min-w-0">
              <div className="text-[11px] font-bold uppercase tracking-wide text-[#6D28D9]">
                Guru ASN (PNS &amp; PPPK)
              </div>
              <div className="font-display font-extrabold text-2xl text-[#0F172A] tabular-nums mt-0.5">
                {stats.asn}
              </div>
              <div className="text-[11px] text-[#475569] mt-0.5 truncate">
                {stats.pns} PNS · {stats.pppk} PPPK
              </div>
            </div>
            <div className="w-11 h-11 rounded-xl bg-[#7C3AED] text-white flex items-center justify-center shrink-0 shadow-xs">
              <Briefcase className="w-5 h-5" />
            </div>
          </div>

          <div
            className="rounded-2xl border border-[#FED7AA] p-4 shadow-[0_2px_8px_rgba(15,23,42,0.04)] flex items-center justify-between gap-3"
            style={{ background: 'linear-gradient(180deg, #FFF3E5 0%, #FFE7CC 100%)' }}
          >
            <div className="min-w-0">
              <div className="text-[11px] font-bold uppercase tracking-wide text-[#C2410C]">
                GTT / Honorer &amp; S2
              </div>
              <div className="font-display font-extrabold text-2xl text-[#0F172A] tabular-nums mt-0.5">
                {stats.honorer + stats.p3kParuh}
              </div>
              <div className="text-[11px] text-[#475569] mt-0.5 truncate">
                {stats.s2} Pendidik Bergelar S2
              </div>
            </div>
            <div className="w-11 h-11 rounded-xl bg-[#F97316] text-white flex items-center justify-center shrink-0 shadow-xs">
              <Award className="w-5 h-5" />
            </div>
          </div>
        </section>

        {/* Main Workspace Card */}
        <section className="bg-white rounded-2xl border border-[#DCE5F2] shadow-[0_2px_10px_rgba(15,23,42,0.04)] p-4 lg:p-5 space-y-4">
          {/* Search, Filter & Action Toolbar */}
          <div className="flex flex-col 2xl:flex-row 2xl:items-center 2xl:justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <div className="flex items-center">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setCurrentPage(1);
                  }}
                  placeholder="Cari nama, NIP, mapel..."
                  className="px-3 py-1.5 text-xs rounded-l-lg border border-r-0 border-[#CBD5E1] bg-white text-[#1E293B] w-48 sm:w-56 focus:outline-none focus:border-[#2563EB]"
                />
                <button
                  type="button"
                  onClick={() => setCurrentPage(1)}
                  aria-label="Cari guru"
                  className="px-2.5 py-1.5 rounded-r-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white border border-[#2563EB] transition-colors"
                >
                  <Search className="w-3.5 h-3.5" />
                </button>
              </div>

              <select
                value={filterEmployment}
                onChange={(e) => {
                  setFilterEmployment(e.target.value);
                  setCurrentPage(1);
                }}
                aria-label="Filter status kepegawaian"
                className="px-3 py-1.5 text-xs rounded-lg border border-[#CBD5E1] bg-white text-[#1E293B]"
              >
                <option value="">Semua Kepegawaian</option>
                {TEACHER_EMPLOYMENT_OPTIONS.map((emp) => (
                  <option key={emp} value={emp}>
                    {emp}
                  </option>
                ))}
              </select>

              <select
                value={filterRole}
                onChange={(e) => {
                  setFilterRole(e.target.value);
                  setCurrentPage(1);
                }}
                aria-label="Filter jabatan"
                className="px-3 py-1.5 text-xs rounded-lg border border-[#CBD5E1] bg-white text-[#1E293B]"
              >
                <option value="">Semua Jabatan</option>
                {TEACHER_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>

              <select
                value={filterStatus}
                onChange={(e) => {
                  setFilterStatus(e.target.value);
                  setCurrentPage(1);
                }}
                aria-label="Filter status aktif"
                className="px-3 py-1.5 text-xs rounded-lg border border-[#CBD5E1] bg-white text-[#1E293B]"
              >
                <option value="">Semua Status</option>
                {TEACHER_STATUS_OPTIONS.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>

              <select
                value={filterProctorRole}
                onChange={(e) => {
                  setFilterProctorRole(e.target.value as '' | 'pengawas' | 'non_pengawas');
                  setCurrentPage(1);
                }}
                aria-label="Filter peran pengawas PAS"
                className="px-3 py-1.5 text-xs rounded-lg border border-[#CBD5E1] bg-white text-[#1E293B]"
              >
                <option value="">Semua Peran PAS</option>
                <option value="pengawas">
                  Pengawas Ujian ({teachers.filter((t) => isTeacherEligibleForProctor(t)).length})
                </option>
                <option value="non_pengawas">
                  Kepsek &amp; Panitia Non-Pengawas (
                  {teachers.filter((t) => !isTeacherEligibleForProctor(t)).length})
                </option>
              </select>

              {(searchQuery || filterEmployment || filterRole || filterStatus || filterProctorRole) && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setFilterEmployment('');
                    setFilterRole('');
                    setFilterStatus('');
                    setFilterProctorRole('');
                    setCurrentPage(1);
                  }}
                  className="px-2.5 py-1.5 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] hover:bg-[#F1F5F9] text-xs font-medium text-[#475569]"
                >
                  Reset Filter
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setImportError(null);
                  setModal({ type: 'import' });
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] text-[#1E293B] text-xs font-bold shadow-2xs transition-colors whitespace-nowrap"
              >
                <CloudUpload className="w-3.5 h-3.5 text-[#2563EB]" />
                Import CSV
              </button>

              <button
                type="button"
                disabled={filteredTeachers.length === 0}
                onClick={() => exportTeachersExcelCsv(filteredTeachers)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-45 text-white text-xs font-bold shadow-xs transition-colors whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                Export Excel
              </button>

              <button
                type="button"
                disabled={teachers.length === 0}
                onClick={onPrintRoster}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0EA5E9] hover:bg-[#0284C7] disabled:opacity-45 text-white text-xs font-bold shadow-xs transition-colors whitespace-nowrap"
              >
                <Printer className="w-3.5 h-3.5" />
                Cetak Daftar
              </button>

              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#22C55E] hover:bg-[#16A34A] text-white text-xs font-bold shadow-xs transition-colors whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Tambah Guru
              </button>

              {/* Reset / Hapus Dropdown Menu */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setManageMenuOpen((prev) => !prev)}
                  aria-expanded={manageMenuOpen}
                  aria-haspopup="menu"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#EF4444] hover:bg-[#DC2626] text-white text-xs font-bold shadow-xs transition-colors whitespace-nowrap"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Reset / Hapus
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform duration-150 ${
                      manageMenuOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {manageMenuOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-20"
                      onClick={() => setManageMenuOpen(false)}
                      aria-hidden="true"
                    />
                    <div
                      role="menu"
                      className="absolute right-0 mt-1.5 w-72 rounded-xl bg-white border border-[#DCE5F2] shadow-xl p-1.5 z-30 space-y-1"
                    >
                      <button
                        type="button"
                        role="menuitem"
                        disabled={teachers.length === 0}
                        onClick={openMarkDeleteModal}
                        className="w-full flex items-start gap-2.5 px-3 py-2.5 rounded-lg hover:bg-[#FEF2F2] disabled:opacity-40 text-left transition-colors"
                      >
                        <div className="w-7 h-7 rounded-lg bg-[#FEE2E2] text-[#DC2626] flex items-center justify-center shrink-0 mt-0.5">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-[#0F172A]">
                            Hapus yang Ditandai
                          </div>
                          <div className="text-[11px] text-[#64748B] leading-snug">
                            Pilih atau tandai beberapa guru sekaligus untuk dihapus
                          </div>
                        </div>
                      </button>

                      <button
                        type="button"
                        role="menuitem"
                        disabled={teachers.length === 0}
                        onClick={() => {
                          setManageMenuOpen(false);
                          setModal({ type: 'confirmDeleteAll' });
                        }}
                        className="w-full flex items-start gap-2.5 px-3 py-2.5 rounded-lg hover:bg-[#FEF2F2] disabled:opacity-40 text-left transition-colors"
                      >
                        <div className="w-7 h-7 rounded-lg bg-[#DC2626] text-white flex items-center justify-center shrink-0 mt-0.5">
                          <Trash2 className="w-3.5 h-3.5" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-[#B91C1C]">Hapus Semua</div>
                          <div className="text-[11px] text-[#64748B] leading-snug">
                            Kosongkan seluruh {teachers.length} daftar data guru
                          </div>
                        </div>
                      </button>

                      <div className="border-t border-[#EEF2F7] my-0.5" />

                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setManageMenuOpen(false);
                          setModal({ type: 'confirmReset' });
                        }}
                        className="w-full flex items-start gap-2.5 px-3 py-2.5 rounded-lg hover:bg-[#EFF6FF] text-left transition-colors"
                      >
                        <div className="w-7 h-7 rounded-lg bg-[#DBEAFE] text-[#1D4ED8] flex items-center justify-center shrink-0 mt-0.5">
                          <RotateCcw className="w-3.5 h-3.5" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-[#1E3A8A]">
                            Reset Ulang Data Guru
                          </div>
                          <div className="text-[11px] text-[#64748B] leading-snug">
                            Pulihkan daftar guru bawaan ({TEACHERS_MASTER.length} guru sekolah)
                          </div>
                        </div>
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Selection Action Bar when rows are checked */}
          {validSelectedIds.size > 0 && (
            <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
              <span className="font-bold text-[#991B1B]">
                {validSelectedIds.size} data guru ditandai untuk aksi massal
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={openMarkDeleteModal}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] text-white font-bold shadow-2xs"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Hapus yang Ditandai ({validSelectedIds.size})
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedIds(new Set())}
                  className="px-3 py-1.5 rounded-lg border border-[#FCA5A5] bg-white hover:bg-[#FFF5F5] text-[#7F1D1D] font-semibold"
                >
                  Batal Pilihan
                </button>
              </div>
            </div>
          )}

          {/* Live Sync Bar with Pengawas Ujian */}
          <div className="rounded-xl border border-[#BFDBFE] bg-[#F0F7FF] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2.5 text-xs">
            <div className="flex items-center gap-2 text-[#1E3A8A] flex-wrap">
              <RefreshCw className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />
              <span>
                <strong>Sinkron Pengawas Ujian:</strong>{' '}
                <strong>{proctors.length}</strong> guru masuk daftar Pengawas Ujian
                {proctors.length > 0
                  ? ` (Kode 01–${String(Math.max(...proctors.map((p) => p.code))).padStart(2, '0')})`
                  : ''}{' '}
                ·{' '}
                <strong>{teachers.filter((t) => !isTeacherEligibleForProctor(t)).length}</strong>{' '}
                Kepsek/Panitia berstatus Non-Pengawas.
              </span>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => {
                  setFilterProctorRole((prev) => (prev === 'pengawas' ? '' : 'pengawas'));
                  setCurrentPage(1);
                }}
                className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold transition-colors ${
                  filterProctorRole === 'pengawas'
                    ? 'bg-[#1D4ED8] text-white border-[#1D4ED8]'
                    : 'bg-white text-[#1D4ED8] border-[#BFDBFE] hover:bg-[#DBEAFE]'
                }`}
              >
                {filterProctorRole === 'pengawas'
                  ? 'Tampilkan Semua Guru'
                  : `Filter Hanya Pengawas (${teachers.filter((t) => isTeacherEligibleForProctor(t)).length})`}
              </button>
              <button
                type="button"
                onClick={() => onNavigateTab('proctor')}
                className="px-2.5 py-1 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[11px] font-bold shadow-2xs transition-colors"
              >
                Lihat Pengawas Ujian
              </button>
            </div>
          </div>

          {/* Split Table + Right Summary Card */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
            {/* Left 9 Columns: Teacher Table & Pagination */}
            <div className="xl:col-span-9 min-w-0 flex flex-col justify-between">
              <div className="overflow-x-auto rounded-xl border border-[#DCE5F2]">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#DCE8FB] text-[#0F295C] font-display font-bold border-b border-[#C7DAFA]">
                      <th className="py-2.5 px-2.5 w-9 text-center">
                        <input
                          type="checkbox"
                          checked={allPageChecked}
                          disabled={pageIds.length === 0}
                          onChange={() => toggleTeacherIds(pageIds)}
                          aria-label="Tandai semua guru di halaman ini"
                          className="w-3.5 h-3.5 accent-[#1D4ED8] rounded cursor-pointer"
                        />
                      </th>
                      <th className="py-2.5 px-2 w-10 text-center">No</th>
                      <th className="py-2.5 px-3">Nama Guru &amp; NIP / NUPTK</th>
                      <th className="py-2.5 px-2 text-center w-12">L/P</th>
                      <th className="py-2.5 px-3">Jabatan &amp; Mata Pelajaran</th>
                      <th className="py-2.5 px-3 whitespace-nowrap">Kepegawaian</th>
                      <th className="py-2.5 px-3 text-center whitespace-nowrap">Status</th>
                      <th className="py-2.5 px-3 text-center w-28 whitespace-nowrap">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF2F7]">
                    {pagedTeachers.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="py-12 px-4 text-center text-[#64748B]">
                          {teachers.length === 0 ? (
                            <div className="flex flex-col items-center gap-3">
                              <p className="font-semibold text-[#334155]">
                                Seluruh daftar data guru telah dikosongkan.
                              </p>
                              <div className="flex flex-wrap items-center justify-center gap-2">
                                <button
                                  type="button"
                                  onClick={openCreateModal}
                                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#22C55E] hover:bg-[#16A34A] text-white text-xs font-bold"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                  Tambah Guru Baru
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    onResetTeachers();
                                    setCurrentPage(1);
                                    flashNotice(
                                      `Daftar guru bawaan (${TEACHERS_MASTER.length} guru) berhasil dipulihkan.`,
                                    );
                                  }}
                                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-bold"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" />
                                  Kembalikan Data Bawaan ({TEACHERS_MASTER.length})
                                </button>
                              </div>
                            </div>
                          ) : (
                            'Tidak ada data guru yang cocok dengan pencarian atau filter.'
                          )}
                        </td>
                      </tr>
                    ) : (
                      pagedTeachers.map((t, idx) => {
                        const isChecked = validSelectedIds.has(t.id);
                        const statusPill =
                          t.status === 'Aktif'
                            ? 'bg-[#22C55E] hover:bg-[#16A34A] text-white'
                            : t.status === 'Cuti / Tugas Belajar'
                              ? 'bg-[#F59E0B] hover:bg-[#D97706] text-white'
                              : 'bg-[#94A3B8] hover:bg-[#64748B] text-white';

                        return (
                          <tr
                            key={t.id}
                            className={`transition-colors ${
                              isChecked ? 'bg-[#EFF6FF]' : 'hover:bg-[#F8FAFF]'
                            }`}
                          >
                            <td className="py-2.5 px-2.5 text-center">
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => toggleTeacherIds([t.id])}
                                aria-label={`Tandai ${t.nama}`}
                                className="w-3.5 h-3.5 accent-[#1D4ED8] rounded cursor-pointer"
                              />
                            </td>
                            <td className="py-2.5 px-2 text-center font-mono text-[#334155] tabular-nums">
                              {startIdx + idx + 1}
                            </td>
                            <td className="py-2.5 px-3">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <div className="w-8 h-8 rounded-full overflow-hidden ring-1 ring-[#DCE5F2] shrink-0 bg-[#F1F5F9]">
                                  <CommitteeAvatar variant={t.avatarVariant} className="w-full h-full" />
                                </div>
                                <div className="min-w-0">
                                  <div className="font-bold text-[#0F172A] truncate">
                                    {t.nama}
                                  </div>
                                  <div className="font-mono text-[10.5px] text-[#64748B] tabular-nums truncate">
                                    {t.nip !== '-' ? `NIP. ${t.nip}` : `NUPTK. ${t.nuptk}`}
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td className="py-2.5 px-2 text-center font-bold text-[#334155]">
                              {t.jenisKelamin}
                            </td>
                            <td className="py-2.5 px-3">
                              <div className="font-semibold text-[#1E293B] truncate">
                                {t.mataPelajaran}
                              </div>
                              <div className="text-[10.5px] text-[#64748B] truncate">
                                {t.jabatan}
                                {t.tugasTambahan && t.tugasTambahan !== '-'
                                  ? ` · ${t.tugasTambahan}`
                                  : ''}
                              </div>
                              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                                {(() => {
                                  const linkedProctor = proctorForTeacherMap.get(t.id);
                                  const eligible = isTeacherEligibleForProctor(t);
                                  const toggleEligibility = () => {
                                    const raw = (t.tugasTambahan || '').trim();
                                    let nextTask: string;
                                    if (eligible) {
                                      const stripped = raw
                                        .replace(/\s*&?\s*Pengawas Ujian(?:\s*\(Kode\s*\d+\))?/gi, '')
                                        .replace(/\s*&?\s*Pengawas(?:\s*Kode\s*\d+)?/gi, '')
                                        .trim();
                                      if (!stripped || stripped === '-') {
                                        nextTask = 'Non-Pengawas PAS';
                                      } else if (
                                        t.jabatan === 'Kepala Sekolah' ||
                                        /panitia|ketua|sekretaris|bendahara|proktor|koordinator/i.test(
                                          stripped,
                                        )
                                      ) {
                                        nextTask = stripped;
                                      } else {
                                        nextTask = `${stripped} (Non-Pengawas)`;
                                      }
                                      onUpdateTeacher(t.id, { ...t, tugasTambahan: nextTask });
                                      flashNotice(
                                        `${t.nama} dikecualikan dari daftar Pengawas Ujian.`,
                                      );
                                    } else {
                                      const cleaned = raw
                                        .replace(/\(?(?:Non-Pengawas PAS|Non-Pengawas|Bukan Pengawas)\)?/gi, '')
                                        .replace(/\s{2,}/g, ' ')
                                        .trim();
                                      if (!cleaned || cleaned === '-') {
                                        nextTask = 'Pengawas Ujian';
                                      } else {
                                        nextTask = `${cleaned} & Pengawas Ujian`;
                                      }
                                      onUpdateTeacher(t.id, { ...t, tugasTambahan: nextTask });
                                      flashNotice(
                                        `${t.nama} dimasukkan ke daftar Pengawas Ujian.`,
                                      );
                                    }
                                  };

                                  if (eligible && linkedProctor) {
                                    return (
                                      <>
                                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#DBEAFE] text-[#1D4ED8] text-[10px] font-bold tabular-nums">
                                          Pengawas · Kode {String(linkedProctor.code).padStart(2, '0')}
                                        </span>
                                        <button
                                          type="button"
                                          onClick={toggleEligibility}
                                          title="Keluarkan guru ini dari tugas pengawas ruang"
                                          className="text-[10px] font-semibold text-[#64748B] hover:text-[#DC2626] underline"
                                        >
                                          Kecualikan
                                        </button>
                                      </>
                                    );
                                  }

                                  return (
                                    <>
                                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#F1F5F9] text-[#475569] text-[10px] font-semibold">
                                        Non-Pengawas PAS
                                      </span>
                                      <button
                                        type="button"
                                        onClick={toggleEligibility}
                                        title="Sertakan guru/panitia ini sebagai Pengawas Ujian"
                                        className="text-[10px] font-bold text-[#2563EB] hover:text-[#1D4ED8] underline"
                                      >
                                        + Jadikan Pengawas
                                      </button>
                                    </>
                                  );
                                })()}
                              </div>
                            </td>
                            <td className="py-2.5 px-3 whitespace-nowrap">
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10.5px] font-bold ${
                                  EMPLOYMENT_BADGE[t.statusKepegawaian]
                                }`}
                              >
                                {t.statusKepegawaian}
                                {t.golongan && t.golongan !== '-' ? ` · ${t.golongan}` : ''}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 text-center whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => cycleActiveStatus(t)}
                                title="Klik untuk ubah status keaktifan guru"
                                className={`inline-flex items-center justify-center px-3 py-0.5 rounded-full text-[10.5px] font-bold transition-colors ${statusPill}`}
                              >
                                {t.status}
                              </button>
                            </td>
                            <td className="py-2 px-3 text-center whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setModal({ type: 'detail', teacher: t })}
                                  title="Lihat profil guru"
                                  className="w-7 h-7 rounded-md bg-[#0EA5E9] hover:bg-[#0284C7] text-white flex items-center justify-center shadow-2xs transition-colors"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openEditModal(t)}
                                  title="Edit data guru"
                                  className="w-7 h-7 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] text-white flex items-center justify-center shadow-2xs transition-colors"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setModal({ type: 'confirmDeleteOne', teacher: t })}
                                  title="Hapus data guru"
                                  className="w-7 h-7 rounded-md bg-[#EF4444] hover:bg-[#DC2626] text-white flex items-center justify-center shadow-2xs transition-colors"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {/* Pagination Footer */}
              <div className="pt-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs text-[#475569]">
                <div className="flex flex-wrap items-center gap-3 tabular-nums">
                  <span>
                    Menampilkan {showingFrom} – {showingTo} dari {filteredTeachers.length} guru
                  </span>
                  {hasCustomData && (
                    <button
                      type="button"
                      onClick={() => setModal({ type: 'confirmReset' })}
                      className="inline-flex items-center gap-1 text-[#1D4ED8] hover:underline font-medium"
                    >
                      <RotateCcw className="w-3 h-3" />
                      Reset Bawaan ({TEACHERS_MASTER.length})
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => setCurrentPage(1)}
                    className="w-7 h-7 rounded-md border border-[#DCE5F2] bg-white hover:bg-[#F1F5F9] disabled:opacity-40 flex items-center justify-center"
                    title="Halaman pertama"
                  >
                    <ChevronsLeft className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => setCurrentPage(Math.max(1, safePage - 1))}
                    className="w-7 h-7 rounded-md border border-[#DCE5F2] bg-white hover:bg-[#F1F5F9] disabled:opacity-40 flex items-center justify-center"
                    title="Halaman sebelumnya"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>

                  {pageNumbers.map((pageNo) => (
                    <button
                      key={pageNo}
                      type="button"
                      onClick={() => setCurrentPage(pageNo)}
                      className={`w-7 h-7 rounded-md text-xs font-semibold tabular-nums transition-colors ${
                        safePage === pageNo
                          ? 'bg-[#2563EB] text-white shadow-2xs'
                          : 'border border-[#DCE5F2] bg-white hover:bg-[#F1F5F9] text-[#334155]'
                      }`}
                    >
                      {pageNo}
                    </button>
                  ))}

                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => setCurrentPage(Math.min(totalPages, safePage + 1))}
                    className="w-7 h-7 rounded-md border border-[#DCE5F2] bg-white hover:bg-[#F1F5F9] disabled:opacity-40 flex items-center justify-center"
                    title="Halaman berikutnya"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => setCurrentPage(totalPages)}
                    className="w-7 h-7 rounded-md border border-[#DCE5F2] bg-white hover:bg-[#F1F5F9] disabled:opacity-40 flex items-center justify-center"
                    title="Halaman terakhir"
                  >
                    <ChevronsRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>

            {/* Right 3 Columns: Informasi Guru & Quick Links */}
            <aside className="xl:col-span-3 space-y-4">
              <div className="rounded-2xl border border-[#DCE5F2] bg-[#F8FAFF] p-4 space-y-3.5">
                <div className="flex items-center gap-2">
                  <div className="w-6 h-6 rounded-full bg-[#2563EB] text-white flex items-center justify-center shrink-0">
                    <Info className="w-3.5 h-3.5" />
                  </div>
                  <h3 className="font-display font-bold text-sm text-[#0F172A]">
                    Rekap Kepegawaian
                  </h3>
                </div>

                <div className="space-y-2.5 text-xs">
                  {TEACHER_EMPLOYMENT_OPTIONS.map((emp) => {
                    const count =
                      emp === 'PNS'
                        ? stats.pns
                        : emp === 'PPPK'
                          ? stats.pppk
                          : emp === 'GTT / Honorer'
                            ? stats.honorer
                            : stats.p3kParuh;
                    const pct = stats.total > 0 ? Math.round((count / stats.total) * 100) : 0;
                    return (
                      <div key={emp} className="space-y-1">
                        <div className="flex items-center justify-between text-[11.5px]">
                          <span className="font-semibold text-[#1E293B]">{emp}</span>
                          <span className="font-mono text-[#475569] tabular-nums">
                            {count} ({pct}%)
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-[#E2E8F0] overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-300"
                            style={{
                              width: `${pct}%`,
                              backgroundColor: EMPLOYMENT_BAR_COLORS[emp],
                            }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="pt-2 border-t border-[#DCE5F2] space-y-1.5 text-[11px] text-[#475569]">
                  <div className="flex items-center justify-between">
                    <span>Rasio Guru Laki-laki</span>
                    <span className="font-mono font-bold text-[#0F172A]">{stats.male} orang</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span>Rasio Guru Perempuan</span>
                    <span className="font-mono font-bold text-[#0F172A]">{stats.female} orang</span>
                  </div>
                </div>
              </div>

              <div className="rounded-2xl border border-[#DCE5F2] bg-white p-4 space-y-2.5">
                <div className="flex items-center gap-2">
                  <div className="w-6 h-6 rounded-full bg-[#1D4ED8] text-white flex items-center justify-center shrink-0">
                    <BookOpen className="w-3.5 h-3.5" />
                  </div>
                  <h3 className="font-display font-bold text-sm text-[#0F172A]">
                    Tautan Terkait
                  </h3>
                </div>

                <button
                  type="button"
                  onClick={() => onNavigateTab('proctor')}
                  className="w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] hover:bg-[#EFF6FF] hover:border-[#BFDBFE] text-xs font-semibold text-[#1E293B] transition-colors"
                >
                  <span className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-[#1D4ED8]" />
                    Pengawas Ujian
                  </span>
                  <ChevronRight className="w-4 h-4 text-[#94A3B8]" />
                </button>

                <button
                  type="button"
                  onClick={() => onNavigateTab('committee')}
                  className="w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] hover:bg-[#EFF6FF] hover:border-[#BFDBFE] text-xs font-semibold text-[#1E293B] transition-colors"
                >
                  <span className="flex items-center gap-2">
                    <Users className="w-4 h-4 text-[#059669]" />
                    Manajemen Panitia
                  </span>
                  <ChevronRight className="w-4 h-4 text-[#94A3B8]" />
                </button>
              </div>
            </aside>
          </div>
        </section>
      </div>

      {/* Interactive Modals */}
      {modal && (
        <div
          className="no-print fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#091A3B]/45"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-2xl border border-[#DCE5F2] shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
            {/* Modal Header */}
            <div className="px-5 py-3.5 border-b border-[#E2E8F0] bg-[#F8FAFF] flex items-center justify-between gap-3">
              <h3 className="font-display font-bold text-sm text-[#0F172A]">
                {modal.type === 'form'
                  ? modal.editing
                    ? `Edit Data Guru — ${modal.editing.nama}`
                    : 'Tambah Data Guru Baru'
                  : modal.type === 'detail'
                    ? 'Detail Biodata Guru Sekolah'
                    : modal.type === 'import'
                      ? 'Import Daftar Guru dari CSV'
                      : modal.type === 'markDelete'
                        ? 'Hapus Data Guru yang Ditandai'
                        : modal.type === 'confirmDeleteOne'
                          ? 'Konfirmasi Hapus Guru'
                          : modal.type === 'confirmDeleteAll'
                            ? 'Hapus Seluruh Data Guru'
                            : 'Reset Ulang Daftar Data Guru'}
              </h3>
              <button
                type="button"
                onClick={() => setModal(null)}
                className="w-8 h-8 rounded-lg border border-[#E2E8F0] bg-white hover:bg-[#F1F5F9] flex items-center justify-center text-[#475569]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="flex-1 overflow-y-auto p-5 text-xs">
              {modal.type === 'form' && (
                <form onSubmit={handleSaveForm} className="space-y-3.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold text-[#334155] mb-1">
                        Nama Lengkap &amp; Gelar *
                      </label>
                      <input
                        type="text"
                        value={formNama}
                        onChange={(e) => setFormNama(e.target.value)}
                        placeholder="Contoh: Hj. Rusidah, S.Pd, M.Pd"
                        className="w-full px-3 py-2 rounded-lg border border-[#CBD5E1] text-[#0F172A]"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-[#334155] mb-1">
                        Mata Pelajaran / Bidang *
                      </label>
                      <input
                        type="text"
                        value={formMapel}
                        onChange={(e) => setFormMapel(e.target.value)}
                        placeholder="Contoh: Matematika / Bahasa Indonesia"
                        className="w-full px-3 py-2 rounded-lg border border-[#CBD5E1] text-[#0F172A]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold text-[#334155] mb-1">NIP</label>
                      <input
                        type="text"
                        value={formNip}
                        onChange={(e) => setFormNip(e.target.value)}
                        placeholder="198203152008012005 atau -"
                        className="w-full px-3 py-2 rounded-lg border border-[#CBD5E1] font-mono tabular-nums text-[#0F172A]"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-[#334155] mb-1">NUPTK</label>
                      <input
                        type="text"
                        value={formNuptk}
                        onChange={(e) => setFormNuptk(e.target.value)}
                        placeholder="16 digit NUPTK atau -"
                        className="w-full px-3 py-2 rounded-lg border border-[#CBD5E1] font-mono tabular-nums text-[#0F172A]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block font-semibold text-[#334155] mb-1">
                        Jenis Kelamin
                      </label>
                      <select
                        value={formGender}
                        onChange={(e) => setFormGender(e.target.value as TeacherGender)}
                        className="w-full px-3 py-2 rounded-lg border border-[#CBD5E1] bg-white text-[#0F172A]"
                      >
                        <option value="L">Laki-laki (L)</option>
                        <option value="P">Perempuan (P)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold text-[#334155] mb-1">Jabatan</label>
                      <select
                        value={formJabatan}
                        onChange={(e) => setFormJabatan(e.target.value as TeacherRole)}
                        className="w-full px-3 py-2 rounded-lg border border-[#CBD5E1] bg-white text-[#0F172A]"
                      >
                        {TEACHER_ROLES.map((r) => (
                          <option key={r} value={r}>
                            {r}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold text-[#334155] mb-1">
                        Status Aktif
                      </label>
                      <select
                        value={formStatus}
                        onChange={(e) => setFormStatus(e.target.value as TeacherActiveStatus)}
                        className="w-full px-3 py-2 rounded-lg border border-[#CBD5E1] bg-white text-[#0F172A]"
                      >
                        {TEACHER_STATUS_OPTIONS.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block font-semibold text-[#334155] mb-1">
                        Status Kepegawaian
                      </label>
                      <select
                        value={formKepegawaian}
                        onChange={(e) =>
                          setFormKepegawaian(e.target.value as TeacherEmploymentStatus)
                        }
                        className="w-full px-3 py-2 rounded-lg border border-[#CBD5E1] bg-white text-[#0F172A]"
                      >
                        {TEACHER_EMPLOYMENT_OPTIONS.map((emp) => (
                          <option key={emp} value={emp}>
                            {emp}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold text-[#334155] mb-1">
                        Pangkat / Golongan
                      </label>
                      <input
                        type="text"
                        value={formGolongan}
                        onChange={(e) => setFormGolongan(e.target.value)}
                        placeholder="IV/a, III/d, IX, atau -"
                        className="w-full px-3 py-2 rounded-lg border border-[#CBD5E1] font-mono text-[#0F172A]"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-[#334155] mb-1">
                        Pendidikan Terakhir
                      </label>
                      <select
                        value={formPendidikan}
                        onChange={(e) => setFormPendidikan(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-[#CBD5E1] bg-white text-[#0F172A]"
                      >
                        <option value="S1">S1 / Sarjana</option>
                        <option value="S2">S2 / Magister</option>
                        <option value="S3">S3 / Doktor</option>
                        <option value="D4">D4</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block font-semibold text-[#334155] mb-1">
                      Tugas Tambahan
                    </label>
                    <input
                      type="text"
                      value={formTugasTambahan}
                      onChange={(e) => setFormTugasTambahan(e.target.value)}
                      placeholder="Contoh: Wali Kelas XI 2, Pembina OSIS, Pengawas PAS"
                      className="w-full px-3 py-2 rounded-lg border border-[#CBD5E1] text-[#0F172A]"
                    />
                  </div>

                  {formError && (
                    <div className="p-2.5 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] font-medium">
                      {formError}
                    </div>
                  )}

                  <div className="flex items-center justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setModal(null)}
                      className="px-4 py-2 rounded-lg border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] text-[#334155] font-semibold"
                    >
                      Batal
                    </button>
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white font-bold shadow-xs"
                    >
                      <Check className="w-4 h-4" />
                      {modal.editing ? 'Simpan Perubahan' : 'Simpan Data Guru'}
                    </button>
                  </div>
                </form>
              )}

              {modal.type === 'detail' && (
                <div className="space-y-4">
                  <div className="flex items-center gap-4 p-4 rounded-xl bg-[#F8FAFF] border border-[#DCE5F2]">
                    <div className="w-16 h-16 rounded-full overflow-hidden ring-2 ring-[#BFDBFE] shrink-0">
                      <CommitteeAvatar
                        variant={modal.teacher.avatarVariant}
                        className="w-full h-full"
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="font-display font-bold text-base text-[#0F172A]">
                        {modal.teacher.nama}
                      </div>
                      <div className="text-xs font-semibold text-[#1D4ED8] mt-0.5">
                        {modal.teacher.jabatan} · {modal.teacher.mataPelajaran}
                      </div>
                      <div className="font-mono text-[11px] text-[#64748B] mt-1 tabular-nums">
                        NIP: {modal.teacher.nip} · NUPTK: {modal.teacher.nuptk}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="p-3 rounded-xl border border-[#E2E8F0]">
                      <div className="text-[11px] text-[#64748B]">Kepegawaian &amp; Golongan</div>
                      <div className="font-semibold text-[#0F172A] mt-1">
                        {modal.teacher.statusKepegawaian}
                        {modal.teacher.golongan !== '-' ? ` (${modal.teacher.golongan})` : ''}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl border border-[#E2E8F0]">
                      <div className="text-[11px] text-[#64748B]">Pendidikan &amp; Status</div>
                      <div className="font-semibold text-[#0F172A] mt-1">
                        {modal.teacher.pendidikan} · {modal.teacher.status} ·{' '}
                        {modal.teacher.jenisKelamin === 'L' ? 'Laki-laki' : 'Perempuan'}
                      </div>
                    </div>
                  </div>

                  <div className="p-3.5 rounded-xl border border-[#E2E8F0]">
                    <div className="text-[11px] text-[#64748B] mb-1">Tugas Tambahan</div>
                    <p className="font-medium text-[#1E293B]">
                      {modal.teacher.tugasTambahan || '-'}
                    </p>
                  </div>

                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => openEditModal(modal.teacher)}
                      className="px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-semibold"
                    >
                      Edit Data
                    </button>
                    <button
                      type="button"
                      onClick={() => setModal(null)}
                      className="px-4 py-2 rounded-lg border border-[#CBD5E1] text-[#334155] font-semibold"
                    >
                      Tutup
                    </button>
                  </div>
                </div>
              )}

              {modal.type === 'import' && (
                <div className="space-y-4">
                  <div className="p-3.5 rounded-xl bg-[#EFF6FF] border border-[#BFDBFE] text-[#1E3A8A] space-y-2">
                    <div className="font-bold">Panduan Import CSV Data Guru</div>
                    <p className="text-[11.5px] leading-relaxed">
                      Gunakan kolom berurutan:{' '}
                      <span className="font-mono font-semibold">
                        Nama Guru, NIP, NUPTK, Jenis Kelamin (L/P), Jabatan, Mata Pelajaran, Tugas
                        Tambahan, Status Kepegawaian, Golongan, Pendidikan, Status
                      </span>
                      .
                    </p>
                    <button
                      type="button"
                      onClick={downloadTeachersCsvTemplate}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-[#93C5FD] text-[#1D4ED8] font-bold hover:bg-[#F8FAFF]"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Unduh Template CSV Guru
                    </button>
                  </div>

                  <div className="space-y-1.5">
                    <label className="block font-semibold text-[#334155]">Mode Penggabungan Data</label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setImportMode('append')}
                        className={`p-3 rounded-xl border text-left transition-colors ${
                          importMode === 'append'
                            ? 'border-[#2563EB] bg-[#EFF6FF] text-[#1E3A8A]'
                            : 'border-[#E2E8F0] bg-white text-[#334155]'
                        }`}
                      >
                        <div className="font-bold">Tambahkan ke Daftar Ada</div>
                        <div className="text-[11px] opacity-80">
                          Menambah baris guru baru tanpa menghapus daftar yang sudah tersimpan
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => setImportMode('replace')}
                        className={`p-3 rounded-xl border text-left transition-colors ${
                          importMode === 'replace'
                            ? 'border-[#2563EB] bg-[#EFF6FF] text-[#1E3A8A]'
                            : 'border-[#E2E8F0] bg-white text-[#334155]'
                        }`}
                      >
                        <div className="font-bold">Ganti Seluruh Daftar Guru</div>
                        <div className="text-[11px] opacity-80">
                          Mengganti seluruh data guru dengan isi file CSV yang diunggah
                        </div>
                      </button>
                    </div>
                  </div>

                  <label className="block border-2 border-dashed border-[#93C5FD] hover:border-[#2563EB] rounded-2xl p-6 text-center cursor-pointer bg-[#F8FAFF] transition-colors">
                    <CloudUpload className="w-8 h-8 text-[#2563EB] mx-auto mb-2" />
                    <div className="font-bold text-[#0F172A]">Pilih File CSV Data Guru</div>
                    <div className="text-[11px] text-[#64748B] mt-0.5">
                      Format .csv dengan pemisah koma (,) atau titik koma (;)
                    </div>
                    <input
                      type="file"
                      accept=".csv,text/csv"
                      onChange={handleImportCsvFile}
                      className="hidden"
                    />
                  </label>

                  {importError && (
                    <div className="p-2.5 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] font-medium">
                      {importError}
                    </div>
                  )}
                </div>
              )}

              {modal.type === 'markDelete' && (
                <div className="space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <input
                      type="text"
                      value={markSearch}
                      onChange={(e) => setMarkSearch(e.target.value)}
                      placeholder="Cari nama guru, NIP, atau mapel..."
                      className="flex-1 px-3 py-2 rounded-lg border border-[#CBD5E1] text-[#0F172A]"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const visibleIds = markFilteredTeachers.map((t) => t.id);
                        const allChecked =
                          visibleIds.length > 0 &&
                          visibleIds.every((id) => markSelectedIds.has(id));
                        setMarkSelectedIds((prev) => {
                          const next = new Set(prev);
                          if (allChecked) {
                            for (const id of visibleIds) next.delete(id);
                          } else {
                            for (const id of visibleIds) next.add(id);
                          }
                          return next;
                        });
                        setMarkConfirmBulk(false);
                      }}
                      className="px-3 py-2 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] hover:bg-[#F1F5F9] font-semibold text-[#1E293B] whitespace-nowrap"
                    >
                      Tandai Semua yang Tampil
                    </button>
                  </div>

                  <div className="max-h-72 overflow-y-auto rounded-xl border border-[#E2E8F0] divide-y divide-[#EEF2F7]">
                    {markFilteredTeachers.length === 0 ? (
                      <div className="p-6 text-center text-[#64748B]">
                        Tidak ada guru yang cocok dengan pencarian.
                      </div>
                    ) : (
                      markFilteredTeachers.map((t) => {
                        const checked = markSelectedIds.has(t.id);
                        return (
                          <label
                            key={t.id}
                            className={`flex items-center justify-between gap-3 px-3 py-2.5 cursor-pointer transition-colors ${
                              checked ? 'bg-[#FEF2F2]' : 'hover:bg-[#F8FAFC]'
                            }`}
                          >
                            <span className="flex items-center gap-2.5 min-w-0">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => {
                                  setMarkSelectedIds((prev) => {
                                    const next = new Set(prev);
                                    if (next.has(t.id)) next.delete(t.id);
                                    else next.add(t.id);
                                    return next;
                                  });
                                  setMarkConfirmBulk(false);
                                }}
                                className="w-4 h-4 accent-[#DC2626]"
                              />
                              <span className="min-w-0">
                                <span className="font-bold text-[#0F172A] block truncate">
                                  {t.nama}
                                </span>
                                <span className="text-[10.5px] text-[#64748B] block truncate">
                                  {t.jabatan} · {t.mataPelajaran} ({t.statusKepegawaian})
                                </span>
                              </span>
                            </span>
                            <span className="font-mono text-[10.5px] text-[#64748B] shrink-0">
                              {t.nip !== '-' ? t.nip : t.nuptk}
                            </span>
                          </label>
                        );
                      })
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#E2E8F0]">
                    <span className="font-semibold text-[#334155]">
                      {markSelectedIds.size} guru ditandai
                    </span>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setModal(null)}
                        className="px-4 py-2 rounded-lg border border-[#CBD5E1] text-[#334155] font-semibold"
                      >
                        Batal
                      </button>

                      {!markConfirmBulk ? (
                        <button
                          type="button"
                          disabled={markSelectedIds.size === 0}
                          onClick={() => setMarkConfirmBulk(true)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#EF4444] hover:bg-[#DC2626] disabled:opacity-40 text-white font-bold"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Hapus {markSelectedIds.size} Guru
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            const idsToDelete = [...markSelectedIds];
                            onDeleteTeachers(idsToDelete);
                            setSelectedIds(new Set());
                            setModal(null);
                            flashNotice(`${idsToDelete.length} data guru ditandai telah dihapus.`);
                          }}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#991B1B] hover:bg-[#7F1D1D] text-white font-bold"
                        >
                          <Check className="w-3.5 h-3.5" />
                          Konfirmasi Hapus ({markSelectedIds.size})
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {modal.type === 'confirmDeleteOne' && (
                <div className="space-y-4">
                  <div className="flex items-start gap-3 p-3.5 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B]">
                    <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <div className="font-bold">Hapus Guru dari Daftar Sekolah?</div>
                      <p>
                        Anda akan menghapus <strong>{modal.teacher.nama}</strong> (
                        {modal.teacher.mataPelajaran}). Tindakan ini tersinkronisasi langsung ke
                        penyimpanan Cloud.
                      </p>
                    </div>
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setModal(null)}
                      className="px-4 py-2 rounded-lg border border-[#CBD5E1] text-[#334155] font-semibold"
                    >
                      Batal
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const removedName = modal.teacher.nama;
                        onDeleteTeacher(modal.teacher.id);
                        setModal(null);
                        flashNotice(`Data guru "${removedName}" telah dihapus.`);
                      }}
                      className="px-4 py-2 rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] text-white font-bold"
                    >
                      Ya, Hapus Guru
                    </button>
                  </div>
                </div>
              )}

              {modal.type === 'confirmDeleteAll' && (
                <div className="space-y-4">
                  <div className="flex items-start gap-3 p-3.5 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B]">
                    <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <div className="font-bold">Kosongkan Seluruh Daftar Data Guru?</div>
                      <p>
                        Semua <strong>{teachers.length} data guru</strong> akan dihapus. Anda masih
                        dapat memulihkan daftar bawaan kapan saja melalui menu{' '}
                        <strong>Reset Ulang Data Guru</strong>.
                      </p>
                    </div>
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setModal(null)}
                      className="px-4 py-2 rounded-lg border border-[#CBD5E1] text-[#334155] font-semibold"
                    >
                      Batal
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteAllTeachers();
                        setSelectedIds(new Set());
                        setCurrentPage(1);
                        setModal(null);
                        flashNotice('Seluruh daftar data guru berhasil dikosongkan.');
                      }}
                      className="px-4 py-2 rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] text-white font-bold"
                    >
                      Ya, Hapus Semua
                    </button>
                  </div>
                </div>
              )}

              {modal.type === 'confirmReset' && (
                <div className="space-y-4">
                  <div className="flex items-start gap-3 p-3.5 rounded-xl bg-[#EFF6FF] border border-[#BFDBFE] text-[#1E3A8A]">
                    <RotateCcw className="w-5 h-5 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <div className="font-bold">Reset Ulang Daftar Guru ke Data Bawaan?</div>
                      <p>
                        Daftar data guru akan dipulihkan ke daftar standar sekolah ({TEACHERS_MASTER.length}{' '}
                        guru SMA Negeri 1 Alalak).
                      </p>
                    </div>
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setModal(null)}
                      className="px-4 py-2 rounded-lg border border-[#CBD5E1] text-[#334155] font-semibold"
                    >
                      Batal
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onResetTeachers();
                        setSelectedIds(new Set());
                        setCurrentPage(1);
                        setModal(null);
                        flashNotice(
                          `Daftar data guru berhasil direset ulang (${TEACHERS_MASTER.length} guru).`,
                        );
                      }}
                      className="px-4 py-2 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white font-bold"
                    >
                      Ya, Reset Ulang
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
