import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  CalendarDays,
  ChevronRight,
  DoorOpen,
  Download,
  FileCheck2,
  Grid3X3,
  Home,
  Pencil,
  Printer,
  Search,
  ShieldCheck,
  Undo2,
  Users,
  X,
} from 'lucide-react';
import type { CommitteeMember } from '../data/committeeData';
import type { ScheduleRow, StudentRecord } from '../data/pasData';
import type { ProctorMatrixSession, ProctorRecord } from '../data/proctorData';
import type { TeacherRecord } from '../data/teacherData';
import type { MainWorkspaceTab, SchoolSettings } from '../types/prepress';
import {
  buildActivityReport,
  buildActivityReportCsv,
} from '../utils/activityReportBuilder';
import type { BeritaAcaraRecord } from '../utils/beritaAcaraStore';
import {
  describeMatrixSession,
  doesTeacherSubjectClashWithExam,
  matchSubjectsForSlot,
} from '../utils/proctorStore';
import {
  parseStartMinutes,
  toIsoDateKey,
  type ExamScheduleEntry,
} from '../utils/scheduleStore';
import type { ActivityReportPrintScope } from './ActivityReportPrintRenderer';

export type ActivityReportSectionTab = 'rooms' | 'subjects' | 'proctors' | 'ba_committee';
type ProctorSortMode = 'code_asc' | 'shifts_desc' | 'shifts_asc' | 'name_asc';

interface ActivityReportWorkspaceProps {
  students: StudentRecord[];
  teachers: TeacherRecord[];
  committeeMembers: CommitteeMember[];
  scheduleEntries: ExamScheduleEntry[];
  schedulesMap: Record<string, ScheduleRow[]>;
  proctors: ProctorRecord[];
  proctorMatrix: ProctorMatrixSession[];
  beritaAcaraRecords: BeritaAcaraRecord[];
  schoolSettings: SchoolSettings;
  academicYear: string;
  onUpdateMatrixSlot: (
    sessionId: string,
    roomIdx: number,
    proctorCode: number | null,
    autoContinue?: boolean,
  ) => void;
  onPrintReport: (scope: ActivityReportPrintScope) => void;
  onNavigateTab: (tab: MainWorkspaceTab) => void;
  onQuickJumpRoom: (
    room: string,
    targetTab: 'studio' | 'sticker' | 'seating' | 'attendance',
  ) => void;
}

function triggerCsvDownload(csv: string, filename: string) {
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export const ActivityReportWorkspace: React.FC<ActivityReportWorkspaceProps> = ({
  students,
  teachers,
  committeeMembers,
  scheduleEntries,
  schedulesMap,
  proctors,
  proctorMatrix,
  beritaAcaraRecords,
  schoolSettings,
  academicYear,
  onUpdateMatrixSlot,
  onPrintReport,
  onNavigateTab,
  onQuickJumpRoom,
}) => {
  const [sectionTab, setSectionTab] = useState<ActivityReportSectionTab>('rooms');
  const [searchQuery, setSearchQuery] = useState('');
  const [roomTierFilter, setRoomTierFilter] = useState<'' | 'X' | 'XI' | 'XII'>('');
  const [proctorSort, setProctorSort] = useState<ProctorSortMode>('code_asc');
  const [proctorStatusFilter, setProctorStatusFilter] = useState<'' | 'Aktif' | 'Tidak Aktif'>('');
  const [detailProctorCode, setDetailProctorCode] = useState<number | null>(null);
  const [matrixEditorOpen, setMatrixEditorOpen] = useState(false);
  const [matrixEditorDayIso, setMatrixEditorDayIso] = useState<string>('');
  const [lastSwapNotice, setLastSwapNotice] = useState<{
    message: string;
    sessionId: string;
    roomIdx: number;
    prevCode: number | null;
  } | null>(null);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);

  const report = useMemo(
    () =>
      buildActivityReport({
        students,
        teachers,
        committeeMembers,
        scheduleEntries,
        schedulesMap,
        proctors,
        proctorMatrix,
        beritaAcaraRecords,
      }),
    [
      students,
      teachers,
      committeeMembers,
      scheduleEntries,
      schedulesMap,
      proctors,
      proctorMatrix,
      beritaAcaraRecords,
    ],
  );

  const { summary } = report;

  const sortedProctors = useMemo(
    () => [...proctors].sort((a, b) => a.code - b.code),
    [proctors],
  );

  const proctorByCode = useMemo(() => {
    const map = new Map<number, ProctorRecord>();
    for (const p of proctors) map.set(p.code, p);
    return map;
  }, [proctors]);

  const proctorMapelByCode = useMemo(() => {
    const byId = new Map<string, TeacherRecord>();
    const byName = new Map<string, TeacherRecord>();
    for (const t of teachers) {
      byId.set(t.id, t);
      const norm = t.nama.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (norm) byName.set(norm, t);
    }
    const map = new Map<number, string>();
    for (const p of proctors) {
      const t =
        (p.teacherId ? byId.get(p.teacherId) : undefined) ??
        byName.get(p.nama.toLowerCase().replace(/[^a-z0-9]/g, ''));
      map.set(p.code, t?.mataPelajaran || p.mataPelajaran || '');
    }
    return map;
  }, [proctors, teachers]);

  const sessionAssignedRooms = useMemo(() => {
    const map = new Map<string, Map<number, number>>();
    for (const sess of proctorMatrix) {
      const codeMap = new Map<number, number>();
      sess.rooms.forEach((c, idx) => {
        if (c !== null && c !== undefined && !codeMap.has(c)) {
          codeMap.set(c, idx + 1);
        }
      });
      map.set(sess.id, codeMap);
    }
    return map;
  }, [proctorMatrix]);

  const orderedMatrixGroups = useMemo(() => {
    const sorted = [...proctorMatrix].sort((a, b) => {
      const isoA = toIsoDateKey(a.date);
      const isoB = toIsoDateKey(b.date);
      if (isoA !== isoB) return isoA.localeCompare(isoB);
      return parseStartMinutes(a.time) - parseStartMinutes(b.time);
    });
    const groups: Array<{
      dayNo: number;
      iso: string;
      date: string;
      shortDate: string;
      dayLabel: string;
      sessions: ProctorMatrixSession[];
    }> = [];
    for (const s of sorted) {
      const iso = toIsoDateKey(s.date);
      let g = groups.find((x) => x.iso === iso);
      if (!g) {
        g = {
          dayNo: groups.length + 1,
          iso,
          date: s.date,
          shortDate: s.shortDate,
          dayLabel: s.dayLabel,
          sessions: [],
        };
        groups.push(g);
      }
      g.sessions.push(s);
    }
    return groups;
  }, [proctorMatrix]);

  const detailProctor = useMemo(
    () =>
      detailProctorCode !== null
        ? report.proctorRows.find((p) => p.code === detailProctorCode) ?? null
        : null,
    [report.proctorRows, detailProctorCode],
  );

  const handleManualReplaceProctor = (
    sessionId: string,
    roomIdx: number,
    prevCode: number | null,
    nextCode: number | null,
    contextLabel: string,
  ) => {
    if (prevCode === nextCode) return;
    onUpdateMatrixSlot(sessionId, roomIdx, nextCode, false);
    const prevName =
      prevCode !== null
        ? `Kode ${String(prevCode).padStart(2, '0')} (${proctorByCode.get(prevCode)?.nama ?? 'Pengawas'})`
        : 'Slot Kosong';
    const nextName =
      nextCode !== null
        ? `Kode ${String(nextCode).padStart(2, '0')} (${proctorByCode.get(nextCode)?.nama ?? 'Pengawas'})`
        : 'Kosong';
    setLastSwapNotice({
      message: `${contextLabel}: ${prevName} diganti menjadi ${nextName}. Beban pengawas & Berita Acara otomatis diperbarui.`,
      sessionId,
      roomIdx,
      prevCode,
    });
  };

  const maxRoomStudents = useMemo(
    () => Math.max(1, ...report.roomRows.map((r) => r.studentCount)),
    [report.roomRows],
  );
  const maxProctorShifts = useMemo(
    () => Math.max(1, ...report.proctorRows.map((p) => p.totalShifts)),
    [report.proctorRows],
  );

  const filteredRooms = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return report.roomRows.filter((r) => {
      if (roomTierFilter) {
        if (roomTierFilter === 'X' && r.tierCounts.X === 0) return false;
        if (roomTierFilter === 'XI' && r.tierCounts.XI === 0) return false;
        if (roomTierFilter === 'XII' && r.tierCounts.XII === 0) return false;
      }
      if (q) {
        const hit =
          r.roomLabel.toLowerCase().includes(q) ||
          r.classesLabel.toLowerCase().includes(q) ||
          r.noRangeLabel.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [report.roomRows, searchQuery, roomTierFilter]);

  const filteredClasses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return report.classRows.filter((c) => {
      if (roomTierFilter && c.tier !== roomTierFilter) return false;
      if (q) {
        const hit =
          c.kelas.toLowerCase().includes(q) ||
          c.rooms.join(', ').toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [report.classRows, searchQuery, roomTierFilter]);

  const filteredSubjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return report.subjectRows.filter((s) => {
      if (roomTierFilter && !s.tiers.includes(roomTierFilter)) return false;
      if (q) {
        const hit =
          s.subject.toLowerCase().includes(q) ||
          s.classesLabel.toLowerCase().includes(q) ||
          s.dates.join(' ').toLowerCase().includes(q) ||
          s.teacherNames.join(' ').toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [report.subjectRows, searchQuery, roomTierFilter]);

  const filteredProctors = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = report.proctorRows.filter((p) => {
      if (proctorStatusFilter && p.status !== proctorStatusFilter) return false;
      if (q) {
        const hit =
          p.nama.toLowerCase().includes(q) ||
          p.nip.toLowerCase().includes(q) ||
          String(p.code).includes(q) ||
          `kode ${String(p.code).padStart(2, '0')}`.includes(q) ||
          p.mataPelajaranGuru.toLowerCase().includes(q) ||
          p.roomsSummary.toLowerCase().includes(q) ||
          p.subjectsSupervised.join(' ').toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (proctorSort === 'shifts_desc') {
        return b.totalShifts - a.totalShifts || a.code - b.code;
      }
      if (proctorSort === 'shifts_asc') {
        return a.totalShifts - b.totalShifts || a.code - b.code;
      }
      if (proctorSort === 'name_asc') {
        return a.nama.localeCompare(b.nama, 'id');
      }
      return a.code - b.code;
    });
  }, [report.proctorRows, searchQuery, proctorStatusFilter, proctorSort]);

  const filteredIncidentBaRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return report.incidentBaRows;
    return report.incidentBaRows.filter(
      (ba) =>
        ba.roomLabel.toLowerCase().includes(q) ||
        ba.subjectLabel.toLowerCase().includes(q) ||
        ba.proctorName.toLowerCase().includes(q) ||
        ba.date.toLowerCase().includes(q) ||
        ba.notes.toLowerCase().includes(q) ||
        ba.absentNumbersText.toLowerCase().includes(q),
    );
  }, [report.incidentBaRows, searchQuery]);

  const filteredCommitteeMembers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return committeeMembers;
    return committeeMembers.filter(
      (cm) =>
        cm.nama.toLowerCase().includes(q) ||
        cm.jabatan.toLowerCase().includes(q) ||
        cm.tugas.toLowerCase().includes(q) ||
        (cm.nip ?? '').toLowerCase().includes(q),
    );
  }, [committeeMembers, searchQuery]);

  const handleExportCsv = (scope: 'rooms' | 'subjects' | 'proctors' | 'full') => {
    const csv = buildActivityReportCsv(
      scope,
      report,
      schoolSettings.schoolName || 'SMA NEGERI 1 ALALAK',
      academicYear,
    );
    const suffix =
      scope === 'full'
        ? 'Lengkap'
        : scope === 'rooms'
          ? 'Peserta_Ruangan'
          : scope === 'subjects'
            ? 'Mapel_Ujian'
            : 'Beban_Pengawas';
    triggerCsvDownload(csv, `Laporan_Kegiatan_PAS_${suffix}_${academicYear.replace('/', '-')}.csv`);
    setExportMenuOpen(false);
  };

  const activePrintScope: ActivityReportPrintScope =
    sectionTab === 'rooms'
      ? 'all'
      : sectionTab === 'subjects'
        ? 'subjects'
        : sectionTab === 'proctors'
          ? 'proctors'
          : 'all';

  return (
    <div className="h-full overflow-y-auto px-4 sm:px-6 py-4 space-y-4">
      {/* Top Royal-Blue Banner */}
      <div
        className="relative rounded-2xl px-5 sm:px-6 py-4 text-white overflow-hidden shadow-[0_6px_20px_rgba(9,47,113,0.18)]"
        style={{
          background: 'linear-gradient(100deg, #092F71 0%, #1046A2 55%, #0A347B 100%)',
        }}
      >
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-12 h-12 rounded-xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
              <BarChart3 className="w-6 h-6 text-white" />
            </div>
            <div className="min-w-0">
              <h1 className="font-display font-extrabold text-xl sm:text-2xl tracking-tight text-white">
                Laporan Kegiatan PAS
              </h1>
              <p className="text-xs sm:text-[13px] text-[#DCE8FF] mt-0.5 truncate">
                {schoolSettings.schoolName || 'SMA Negeri 1 Alalak'} · Semester{' '}
                {schoolSettings.semester} · Tahun Pelajaran {academicYear}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <nav
              aria-label="Breadcrumb"
              className="hidden md:flex items-center gap-1.5 text-xs text-[#DCE8FF] font-medium mr-2"
            >
              <button
                type="button"
                onClick={() => onNavigateTab('dashboard')}
                className="flex items-center gap-1 hover:text-white transition-colors whitespace-nowrap"
              >
                <Home className="w-3.5 h-3.5" />
                <span>Dashboard</span>
              </button>
              <ChevronRight className="w-3.5 h-3.5 text-white/60" />
              <span className="text-white font-semibold whitespace-nowrap">Laporan Kegiatan</span>
            </nav>

            <div className="relative">
              <button
                type="button"
                onClick={() => setExportMenuOpen((prev) => !prev)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white/15 hover:bg-white/25 border border-white/25 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5 text-[#FFD43B]" />
                Unduh Excel (CSV)
              </button>
              {exportMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-20"
                    onClick={() => setExportMenuOpen(false)}
                    aria-hidden="true"
                  />
                  <div className="absolute right-0 mt-1.5 w-60 rounded-xl bg-white border border-[#DCE5F2] shadow-lg p-1.5 z-30 text-[#0F172A] text-xs space-y-0.5">
                    <button
                      type="button"
                      onClick={() => handleExportCsv('full')}
                      className="w-full text-left px-3 py-2 rounded-lg hover:bg-[#EFF6FF] font-bold text-[#0F295C]"
                    >
                      Laporan Lengkap (Semua Tabel)
                    </button>
                    <button
                      type="button"
                      onClick={() => handleExportCsv('rooms')}
                      className="w-full text-left px-3 py-2 rounded-lg hover:bg-[#F8FAFC]"
                    >
                      Rekap Peserta per Ruangan
                    </button>
                    <button
                      type="button"
                      onClick={() => handleExportCsv('subjects')}
                      className="w-full text-left px-3 py-2 rounded-lg hover:bg-[#F8FAFC]"
                    >
                      Rekap Mata Pelajaran Diujikan
                    </button>
                    <button
                      type="button"
                      onClick={() => handleExportCsv('proctors')}
                      className="w-full text-left px-3 py-2 rounded-lg hover:bg-[#F8FAFC]"
                    >
                      Rekap Beban Mengawas Pengawas
                    </button>
                  </div>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={() => onPrintReport('all')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#FACC15] hover:bg-[#EAB308] text-[#092252] text-xs font-bold shadow-xs transition-colors whitespace-nowrap shrink-0"
            >
              <Printer className="w-3.5 h-3.5" />
              Cetak Laporan Resmi
            </button>
          </div>
        </div>
      </div>

      {/* 4 Single-Elevation KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-[#DCE5F2] p-4 flex items-start justify-between gap-3">
          <div>
            <div className="text-xs font-semibold text-[#475569]">Peserta &amp; Ruangan</div>
            <div className="mt-1 font-display font-extrabold text-2xl text-[#0F295C] tabular-nums">
              {summary.totalStudents} Peserta
            </div>
            <div className="mt-1 text-[11px] text-[#64748B] tabular-nums">
              {summary.totalRooms} Ruang · {summary.totalClasses} Kelas · {summary.totalDesks} Meja
            </div>
            <div className="mt-0.5 text-[11px] text-[#64748B] font-mono tabular-nums">
              X: {summary.tierCounts.X} · XI: {summary.tierCounts.XI} · XII: {summary.tierCounts.XII}
            </div>
          </div>
          <div className="w-10 h-10 rounded-lg bg-[#EFF6FF] border border-[#DBEAFE] flex items-center justify-center text-[#1D4ED8] shrink-0">
            <DoorOpen className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white rounded-xl border border-[#DCE5F2] p-4 flex items-start justify-between gap-3">
          <div>
            <div className="text-xs font-semibold text-[#475569]">Mata Pelajaran Diujikan</div>
            <div className="mt-1 font-display font-extrabold text-2xl text-[#0F295C] tabular-nums">
              {summary.uniqueSubjectsCount} Mapel
            </div>
            <div className="mt-1 text-[11px] text-[#64748B] tabular-nums">
              {summary.activeScheduleEntries} Jadwal Aktif · {summary.examDaysCount} Hari Ujian
            </div>
            <div className="mt-0.5 text-[11px] text-[#64748B] tabular-nums">
              {summary.matrixSessionsCount} Sesi Matriks Terjadwal
            </div>
          </div>
          <div className="w-10 h-10 rounded-lg bg-[#ECFDF5] border border-[#D1FAE5] flex items-center justify-center text-[#059669] shrink-0">
            <BookOpen className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white rounded-xl border border-[#DCE5F2] p-4 flex items-start justify-between gap-3">
          <div>
            <div className="text-xs font-semibold text-[#475569]">Penugasan Mengawas</div>
            <div className="mt-1 font-display font-extrabold text-2xl text-[#0F295C] tabular-nums">
              {summary.totalProctorShifts} Sesi Ruang
            </div>
            <div className="mt-1 text-[11px] text-[#64748B] tabular-nums">
              {summary.activeProctors} Pengawas Aktif · Rata-rata {summary.avgShiftsPerProctor}x
            </div>
            <div className="mt-0.5 text-[11px] text-[#64748B] tabular-nums">
              {summary.subjectClashTotal === 0
                ? 'Bebas bentrok mapel pengampu'
                : `${summary.subjectClashTotal} slot mapel guru = ujian`}
            </div>
          </div>
          <div className="w-10 h-10 rounded-lg bg-[#FFF7ED] border border-[#FED7AA] flex items-center justify-center text-[#EA580C] shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white rounded-xl border border-[#DCE5F2] p-4 flex items-start justify-between gap-3">
          <div>
            <div className="text-xs font-semibold text-[#475569]">Berita Acara &amp; Kehadiran</div>
            <div className="mt-1 font-display font-extrabold text-2xl text-[#0F295C] tabular-nums">
              {summary.attendanceRatePct}% Hadir
            </div>
            <div className="mt-1 text-[11px] text-[#64748B] tabular-nums">
              {summary.totalBeritaAcara} Lembar BA · {summary.customBeritaAcaraCount} Terisi Khusus
            </div>
            <div className="mt-0.5 text-[11px] text-[#64748B] tabular-nums">
              {summary.baAbsentTotal} Ketidakhadiran · {summary.baWithNotesCount} Catatan
            </div>
          </div>
          <div className="w-10 h-10 rounded-lg bg-[#F5F3FF] border border-[#DDD6FE] flex items-center justify-center text-[#6D28D9] shrink-0">
            <FileCheck2 className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Main Single-Elevation Report Panel */}
      <section className="bg-white rounded-2xl border border-[#DCE5F2] overflow-hidden">
        {/* Segmented Sub-Tab & Filter Toolbar */}
        <div className="px-5 py-3.5 border-b border-[#E2E8F0] flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="inline-flex p-1 rounded-lg bg-[#F1F5F9] border border-[#E2E8F0] gap-1 flex-wrap">
            <button
              type="button"
              onClick={() => setSectionTab('rooms')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                sectionTab === 'rooms'
                  ? 'bg-[#1D4ED8] text-white'
                  : 'text-[#475569] hover:text-[#0F295C]'
              }`}
            >
              Peserta per Ruang ({report.roomRows.length})
            </button>
            <button
              type="button"
              onClick={() => setSectionTab('subjects')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                sectionTab === 'subjects'
                  ? 'bg-[#1D4ED8] text-white'
                  : 'text-[#475569] hover:text-[#0F295C]'
              }`}
            >
              Mapel &amp; Hari Ujian ({report.subjectRows.length})
            </button>
            <button
              type="button"
              onClick={() => setSectionTab('proctors')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                sectionTab === 'proctors'
                  ? 'bg-[#1D4ED8] text-white'
                  : 'text-[#475569] hover:text-[#0F295C]'
              }`}
            >
              Beban Pengawas ({report.proctorRows.length})
            </button>
            <button
              type="button"
              onClick={() => setSectionTab('ba_committee')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                sectionTab === 'ba_committee'
                  ? 'bg-[#1D4ED8] text-white'
                  : 'text-[#475569] hover:text-[#0F295C]'
              }`}
            >
              Berita Acara &amp; Panitia
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[200px]">
              <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  sectionTab === 'rooms'
                    ? 'Cari ruangan atau kelas...'
                    : sectionTab === 'subjects'
                      ? 'Cari mata pelajaran atau kelas...'
                      : sectionTab === 'proctors'
                        ? 'Cari nama, kode, NIP, ruang...'
                        : 'Cari catatan atau panitia...'
                }
                className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-[#CBD5E1] bg-white text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#2563EB]"
              />
            </div>

            {(sectionTab === 'rooms' || sectionTab === 'subjects') && (
              <select
                value={roomTierFilter}
                onChange={(e) => setRoomTierFilter(e.target.value as '' | 'X' | 'XI' | 'XII')}
                aria-label="Filter Jenjang Kelas"
                className="px-3 py-1.5 rounded-lg border border-[#CBD5E1] bg-white text-xs font-medium text-[#1E293B]"
              >
                <option value="">Semua Jenjang</option>
                <option value="X">Kelas X</option>
                <option value="XI">Kelas XI</option>
                <option value="XII">Kelas XII</option>
              </select>
            )}

            {sectionTab === 'proctors' && (
              <>
                <select
                  value={proctorStatusFilter}
                  onChange={(e) =>
                    setProctorStatusFilter(e.target.value as '' | 'Aktif' | 'Tidak Aktif')
                  }
                  aria-label="Filter Status Pengawas"
                  className="px-3 py-1.5 rounded-lg border border-[#CBD5E1] bg-white text-xs font-medium text-[#1E293B]"
                >
                  <option value="">Semua Status</option>
                  <option value="Aktif">Aktif</option>
                  <option value="Tidak Aktif">Tidak Aktif</option>
                </select>
                <select
                  value={proctorSort}
                  onChange={(e) => setProctorSort(e.target.value as ProctorSortMode)}
                  aria-label="Urutkan Beban Pengawas"
                  className="px-3 py-1.5 rounded-lg border border-[#CBD5E1] bg-white text-xs font-medium text-[#1E293B]"
                >
                  <option value="code_asc">Urut Kode (01–N)</option>
                  <option value="shifts_desc">Mengawas Terbanyak</option>
                  <option value="shifts_asc">Mengawas Tersedikit</option>
                  <option value="name_asc">Nama A–Z</option>
                </select>
              </>
            )}

            {sectionTab !== 'ba_committee' && (
              <button
                type="button"
                onClick={() => onPrintReport(activePrintScope)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] text-[#0F295C] text-xs font-semibold whitespace-nowrap shrink-0"
              >
                <Printer className="w-3.5 h-3.5 text-[#1D4ED8]" />
                Cetak Seksi Ini
              </button>
            )}
          </div>
        </div>

        {/* SECTION 1: PESERTA PER RUANG & KELAS */}
        {sectionTab === 'rooms' && (
          <div className="p-5 space-y-6">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div>
                  <h2 className="font-display font-bold text-base text-[#0F295C]">
                    Rekapitulasi Jumlah Peserta Mengikuti Ruangan
                  </h2>
                  <p className="text-xs text-[#64748B]">
                    Jumlah siswa terdaftar, kebutuhan meja, sebaran jenjang X/XI/XII, dan sesi ujian di setiap ruang.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateTab('seating')}
                  className="px-3 py-1.5 rounded-lg border border-[#CBD5E1] hover:bg-[#F8FAFC] text-xs font-semibold text-[#1D4ED8] whitespace-nowrap"
                >
                  Buka Pembagian Ruang
                </button>
              </div>

              <div className="overflow-x-auto rounded-xl border border-[#DCE5F2]">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#EEF4FC] text-[#0F295C] font-bold border-b border-[#D8E4F3]">
                      <th className="py-2.5 px-3">Ruangan</th>
                      <th className="py-2.5 px-3 text-right">Peserta</th>
                      <th className="py-2.5 px-3 w-32">Kepadatan</th>
                      <th className="py-2.5 px-3 text-right">Meja</th>
                      <th className="py-2.5 px-3 text-right">X</th>
                      <th className="py-2.5 px-3 text-right">XI</th>
                      <th className="py-2.5 px-3 text-right">XII</th>
                      <th className="py-2.5 px-3">Kelas Peserta</th>
                      <th className="py-2.5 px-3 text-center">No. Peserta</th>
                      <th className="py-2.5 px-3 text-right">Sesi Ujian</th>
                      <th className="py-2.5 px-3 text-right">Hadir / Absen BA</th>
                      <th className="py-2.5 px-3 text-center">Pintasan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF2F7] tabular-nums">
                    {filteredRooms.length === 0 ? (
                      <tr>
                        <td colSpan={12} className="py-10 text-center text-[#64748B]">
                          Tidak ada data ruangan yang cocok dengan filter pencarian.
                        </td>
                      </tr>
                    ) : (
                      filteredRooms.map((r) => {
                        const pct = Math.round((r.studentCount / maxRoomStudents) * 100);
                        return (
                          <tr key={r.roomLabel} className="hover:bg-[#F8FAFF] transition-colors">
                            <td className="py-2.5 px-3 font-bold text-[#0F295C] whitespace-nowrap">
                              {r.roomLabel}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono font-bold text-[#1D4ED8]">
                              {r.studentCount}
                            </td>
                            <td className="py-2.5 px-3">
                              <div className="h-2 w-full rounded-full bg-[#E2E8F0] overflow-hidden">
                                <div
                                  className="h-full bg-[#2563EB] rounded-full"
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono text-[#334155]">
                              {r.deskCount}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono text-[#334155]">
                              {r.tierCounts.X}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono text-[#334155]">
                              {r.tierCounts.XI}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono text-[#334155]">
                              {r.tierCounts.XII}
                            </td>
                            <td className="py-2.5 px-3 text-[#1E293B] font-medium">
                              {r.classesLabel}
                            </td>
                            <td className="py-2.5 px-3 text-center font-mono text-[11px] text-[#475569] whitespace-nowrap">
                              {r.noRangeLabel}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono text-[#0F295C] font-semibold">
                              {r.examSessionCount}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono text-[11px] whitespace-nowrap">
                              <span className="text-[#059669] font-semibold">
                                {r.baPresentTotal}
                              </span>
                              <span className="text-[#94A3B8]"> / </span>
                              <span
                                className={
                                  r.baAbsentTotal > 0
                                    ? 'text-[#DC2626] font-bold'
                                    : 'text-[#64748B]'
                                }
                              >
                                {r.baAbsentTotal}
                              </span>
                            </td>
                            <td className="py-2 px-3 text-center whitespace-nowrap">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => onQuickJumpRoom(r.roomLabel, 'seating')}
                                  className="px-2 py-1 rounded border border-[#CBD5E1] hover:bg-[#EFF6FF] text-[11px] font-semibold text-[#1D4ED8]"
                                >
                                  Denah
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onQuickJumpRoom(r.roomLabel, 'attendance')}
                                  className="px-2 py-1 rounded border border-[#CBD5E1] hover:bg-[#ECFDF5] text-[11px] font-semibold text-[#047857]"
                                >
                                  Absen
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
            </div>

            {/* Rombel Kelas Breakdown */}
            <div className="pt-2 border-t border-[#E2E8F0]">
              <h3 className="font-display font-bold text-sm text-[#0F295C] mb-2.5">
                Sebaran Peserta per Rombongan Belajar ({filteredClasses.length} Kelas)
              </h3>
              <div className="overflow-x-auto rounded-xl border border-[#DCE5F2]">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#F8FAFC] text-[#0F295C] font-bold border-b border-[#DCE5F2]">
                      <th className="py-2 px-3">Kelas</th>
                      <th className="py-2 px-3 text-center">Jenjang</th>
                      <th className="py-2 px-3 text-right">Jumlah Siswa</th>
                      <th className="py-2 px-3">Ruang Penempatan</th>
                      <th className="py-2 px-3 text-center">Rentang No. Peserta</th>
                      <th className="py-2 px-3 text-right">Mapel Dijadwalkan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF2F7] tabular-nums">
                    {filteredClasses.map((c) => (
                      <tr key={c.kelas} className="hover:bg-[#F8FAFF]">
                        <td className="py-2 px-3 font-bold text-[#0F295C]">{c.kelas}</td>
                        <td className="py-2 px-3 text-center text-[#475569]">{c.tier}</td>
                        <td className="py-2 px-3 text-right font-mono font-bold text-[#1D4ED8]">
                          {c.studentCount}
                        </td>
                        <td className="py-2 px-3 font-mono text-[#334155]">
                          {c.rooms.join(', ')}
                        </td>
                        <td className="py-2 px-3 text-center font-mono text-[11px] text-[#475569]">
                          {c.noRangeLabel}
                        </td>
                        <td className="py-2 px-3 text-right font-mono text-[#0F295C]">
                          {c.examSubjectCount} mapel
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* SECTION 2: MATA PELAJARAN & HARI UJIAN */}
        {sectionTab === 'subjects' && (
          <div className="p-5 space-y-6">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div>
                  <h2 className="font-display font-bold text-base text-[#0F295C]">
                    Rekapitulasi Mata Pelajaran yang Diujikan ({filteredSubjects.length} Mapel)
                  </h2>
                  <p className="text-xs text-[#64748B]">
                    Dihitung dari jadwal ulangan aktif beserta jumlah sesi, kelas peserta, estimasi peserta, dan guru pengampu.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateTab('schedule')}
                  className="px-3 py-1.5 rounded-lg border border-[#CBD5E1] hover:bg-[#F8FAFC] text-xs font-semibold text-[#1D4ED8] whitespace-nowrap"
                >
                  Buka Jadwal Ulangan
                </button>
              </div>

              <div className="overflow-x-auto rounded-xl border border-[#DCE5F2]">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#EEF4FC] text-[#0F295C] font-bold border-b border-[#D8E4F3]">
                      <th className="py-2.5 px-3 text-center w-10">No</th>
                      <th className="py-2.5 px-3">Mata Pelajaran</th>
                      <th className="py-2.5 px-3 text-center">Jenjang</th>
                      <th className="py-2.5 px-3">Kelas Peserta</th>
                      <th className="py-2.5 px-3 text-right">Sesi</th>
                      <th className="py-2.5 px-3 text-right">Peserta</th>
                      <th className="py-2.5 px-3">Tanggal Pelaksanaan</th>
                      <th className="py-2.5 px-3 text-right">Guru Pengampu</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF2F7] tabular-nums">
                    {filteredSubjects.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="py-10 text-center text-[#64748B]">
                          Belum ada mata pelajaran aktif pada jadwal ujian yang cocok dengan filter.
                        </td>
                      </tr>
                    ) : (
                      filteredSubjects.map((s, idx) => (
                        <tr key={s.subject} className="hover:bg-[#F8FAFF]">
                          <td className="py-2.5 px-3 text-center font-mono text-[#475569]">
                            {idx + 1}
                          </td>
                          <td className="py-2.5 px-3 font-bold text-[#0F295C]">{s.subject}</td>
                          <td className="py-2.5 px-3 text-center font-semibold text-[#334155]">
                            {s.tiers.join(', ') || '-'}
                          </td>
                          <td className="py-2.5 px-3 text-[#334155]">{s.classesLabel}</td>
                          <td className="py-2.5 px-3 text-right font-mono font-bold text-[#1D4ED8]">
                            {s.sessionCount}x
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono font-semibold text-[#0F295C]">
                            {s.participantCount}
                          </td>
                          <td className="py-2.5 px-3 text-[#475569]">{s.dateRangeLabel}</td>
                          <td
                            className="py-2.5 px-3 text-right font-mono text-[#334155]"
                            title={s.teacherNames.join(', ') || 'Belum ada di Data Guru'}
                          >
                            {s.teacherCount} guru
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Per-Day Breakdown */}
            <div className="pt-2 border-t border-[#E2E8F0]">
              <h3 className="font-display font-bold text-sm text-[#0F295C] mb-2.5 flex items-center gap-2">
                <CalendarDays className="w-4 h-4 text-[#1D4ED8]" />
                Rekapitulasi per Hari Pelaksanaan ({report.dayRows.length} Hari)
              </h3>
              <div className="overflow-x-auto rounded-xl border border-[#DCE5F2]">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#F8FAFC] text-[#0F295C] font-bold border-b border-[#DCE5F2]">
                      <th className="py-2 px-3 text-center w-14">Hari</th>
                      <th className="py-2 px-3">Tanggal</th>
                      <th className="py-2 px-3 text-right">Sesi Ujian</th>
                      <th className="py-2 px-3 text-right">Slot Ruang Terisi</th>
                      <th className="py-2 px-3 text-right">Pengawas Bertugas</th>
                      <th className="py-2 px-3">Daftar Mata Pelajaran</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF2F7] tabular-nums">
                    {report.dayRows.map((d) => (
                      <tr key={d.isoDate} className="hover:bg-[#F8FAFF]">
                        <td className="py-2 px-3 text-center font-mono font-bold text-[#1D4ED8]">
                          H{d.dayNo}
                        </td>
                        <td className="py-2 px-3 font-semibold text-[#0F295C] whitespace-nowrap">
                          {d.dateLabel}
                        </td>
                        <td className="py-2 px-3 text-right font-mono">{d.sessionCount}</td>
                        <td className="py-2 px-3 text-right font-mono font-bold text-[#0F295C]">
                          {d.activeRoomSlots}
                        </td>
                        <td className="py-2 px-3 text-right font-mono text-[#047857]">
                          {d.proctorCodesUsed} orang
                        </td>
                        <td className="py-2 px-3 text-[#475569]">
                          {d.subjects.join(', ') || '-'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* SECTION 3: BEBAN MENGAWAS PENGAWAS RUANGAN */}
        {sectionTab === 'proctors' && (
          <div className="p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display font-bold text-base text-[#0F295C]">
                  Rekapitulasi &amp; Edit Beban Mengawas per Pengawas Ruangan
                </h2>
                <p className="text-xs text-[#64748B]">
                  Menampilkan total sesi mengawas &amp; rincian ruangan. Klik <strong className="text-[#0F295C]">Detail / Ganti</strong> atau <strong className="text-[#0F295C]">Edit Slot Matriks</strong> untuk mengganti pengawas berhalangan ke pengawas pengganti secara manual.
                </p>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => {
                    if (!matrixEditorDayIso && orderedMatrixGroups.length > 0) {
                      setMatrixEditorDayIso(orderedMatrixGroups[0].iso);
                    }
                    setMatrixEditorOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold whitespace-nowrap shrink-0"
                >
                  <Grid3X3 className="w-3.5 h-3.5" />
                  Edit Slot Matriks
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateTab('proctor')}
                  className="px-3 py-1.5 rounded-lg border border-[#CBD5E1] hover:bg-[#F8FAFC] text-xs font-semibold text-[#1D4ED8] whitespace-nowrap shrink-0"
                >
                  Buka Matriks Penuh
                </button>
              </div>
            </div>

            {lastSwapNotice && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] px-3.5 py-2.5 text-xs text-[#1E3A8A]">
                <span className="font-medium">{lastSwapNotice.message}</span>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateMatrixSlot(
                        lastSwapNotice.sessionId,
                        lastSwapNotice.roomIdx,
                        lastSwapNotice.prevCode,
                        false,
                      );
                      setLastSwapNotice(null);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#93C5FD] bg-white hover:bg-[#DBEAFE] text-[#1D4ED8] font-semibold whitespace-nowrap"
                  >
                    <Undo2 className="w-3 h-3" />
                    Urungkan
                  </button>
                  <button
                    type="button"
                    onClick={() => setLastSwapNotice(null)}
                    aria-label="Tutup pemberitahuan"
                    className="p-1 text-[#475569] hover:text-[#0F172A]"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}

            <div className="overflow-x-auto rounded-xl border border-[#DCE5F2]">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#EEF4FC] text-[#0F295C] font-bold border-b border-[#D8E4F3]">
                    <th className="py-2.5 px-3 text-center w-14">Kode</th>
                    <th className="py-2.5 px-3 min-w-[190px]">Nama Pengawas &amp; NIP</th>
                    <th className="py-2.5 px-3">Mapel Guru</th>
                    <th className="py-2.5 px-3 text-right">Mengawas</th>
                    <th className="py-2.5 px-3 w-28">Proporsi</th>
                    <th className="py-2.5 px-3 text-right">Ruang</th>
                    <th className="py-2.5 px-3 min-w-[200px]">Rincian Ruang &amp; Frekuensi</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3 text-center w-28">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF2F7] tabular-nums">
                  {filteredProctors.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-10 text-center text-[#64748B]">
                        Tidak ada pengawas yang sesuai dengan filter.
                      </td>
                    </tr>
                  ) : (
                    filteredProctors.map((p) => {
                      const pct = Math.round((p.totalShifts / maxProctorShifts) * 100);
                      return (
                        <tr key={p.proctorId} className="hover:bg-[#F8FAFF] transition-colors">
                          <td className="py-2.5 px-3 text-center font-mono font-bold text-[#1D4ED8]">
                            {String(p.code).padStart(2, '0')}
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="font-bold text-[#0F295C]">{p.nama}</div>
                            <div className="font-mono text-[10.5px] text-[#64748B]">
                              {p.nip}
                              {p.teacherNoUrut !== null ? ` · Guru #${p.teacherNoUrut}` : ''}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-[#334155]">{p.mataPelajaranGuru}</td>
                          <td className="py-2.5 px-3 text-right font-mono font-extrabold text-[#0F295C]">
                            {p.totalShifts}x
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="h-2 w-full rounded-full bg-[#E2E8F0] overflow-hidden">
                              <div
                                className={`h-full rounded-full ${
                                  p.totalShifts === 0 ? 'bg-[#CBD5E1]' : 'bg-[#EA580C]'
                                }`}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono text-[#334155]">
                            {p.activeRoomCount}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-[11px] text-[#1E293B]">
                            {p.roomsSummary}
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <span
                              className={`text-[11px] font-semibold ${
                                p.status === 'Aktif' ? 'text-[#16A34A]' : 'text-[#D97706]'
                              }`}
                            >
                              {p.status}
                            </span>
                            {p.subjectClashCount > 0 && (
                              <div className="text-[10px] text-[#D97706] font-semibold">
                                {p.subjectClashCount} bentrok mapel
                              </div>
                            )}
                          </td>
                          <td className="py-2 px-3 text-center">
                            <button
                              type="button"
                              onClick={() => setDetailProctorCode(p.code)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#CBD5E1] bg-white hover:bg-[#EFF6FF] text-[#1D4ED8] text-[11px] font-semibold whitespace-nowrap shrink-0"
                            >
                              <Pencil className="w-3 h-3" />
                              Detail / Ganti
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* SECTION 4: BERITA ACARA & KEPANITIAAN */}
        {sectionTab === 'ba_committee' && (
          <div className="p-5 space-y-6">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div>
                  <h2 className="font-display font-bold text-base text-[#0F295C]">
                    Rekapitulasi Kehadiran &amp; Catatan Berita Acara
                  </h2>
                  <p className="text-xs text-[#64748B]">
                    Total terdaftar {summary.baRegisteredTotal} kursi-sesi · Hadir{' '}
                    {summary.baPresentTotal} ({summary.attendanceRatePct}%) · Tidak Hadir{' '}
                    {summary.baAbsentTotal} · {summary.customBeritaAcaraCount} sesi telah disesuaikan.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateTab('berita_acara')}
                  className="px-3 py-1.5 rounded-lg border border-[#CBD5E1] hover:bg-[#F8FAFC] text-xs font-semibold text-[#1D4ED8] whitespace-nowrap"
                >
                  Buka Berita Acara
                </button>
              </div>

              <div className="overflow-x-auto rounded-xl border border-[#DCE5F2]">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#EEF4FC] text-[#0F295C] font-bold border-b border-[#D8E4F3]">
                      <th className="py-2.5 px-3">Tanggal &amp; Jam</th>
                      <th className="py-2.5 px-3">Ruang</th>
                      <th className="py-2.5 px-3">Mata Pelajaran</th>
                      <th className="py-2.5 px-3">Pengawas</th>
                      <th className="py-2.5 px-3 text-right">Terdaftar</th>
                      <th className="py-2.5 px-3 text-right">Hadir</th>
                      <th className="py-2.5 px-3 text-right">Absen</th>
                      <th className="py-2.5 px-3">Catatan / Nomor Absen</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF2F7] tabular-nums">
                    {filteredIncidentBaRows.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="py-8 text-center text-[#64748B]">
                          {report.incidentBaRows.length === 0
                            ? `Belum ada ketidakhadiran peserta atau catatan kejadian khusus pada ${summary.totalBeritaAcara} lembar Berita Acara. Seluruh sesi tercatat hadir 100%.`
                            : 'Tidak ada data Berita Acara yang cocok dengan pencarian.'}
                        </td>
                      </tr>
                    ) : (
                      filteredIncidentBaRows.map((ba) => (
                        <tr key={ba.id} className="hover:bg-[#F8FAFF]">
                          <td className="py-2 px-3 whitespace-nowrap">
                            <div className="font-semibold text-[#0F295C]">{ba.date}</div>
                            <div className="font-mono text-[10.5px] text-[#64748B]">{ba.time}</div>
                          </td>
                          <td className="py-2 px-3 font-bold text-[#0F295C] whitespace-nowrap">
                            {ba.roomLabel}
                          </td>
                          <td className="py-2 px-3 text-[#334155]">{ba.subjectLabel}</td>
                          <td className="py-2 px-3 text-[#334155]">{ba.proctorName}</td>
                          <td className="py-2 px-3 text-right font-mono">{ba.registeredCount}</td>
                          <td className="py-2 px-3 text-right font-mono text-[#059669] font-semibold">
                            {ba.presentCount}
                          </td>
                          <td className="py-2 px-3 text-right font-mono font-bold text-[#DC2626]">
                            {ba.absentCount}
                          </td>
                          <td className="py-2 px-3 text-[#475569]">
                            {ba.absentNumbersText && ba.absentNumbersText !== '-' && (
                              <div>No. Tidak Hadir: {ba.absentNumbersText}</div>
                            )}
                            {ba.notes && <div>{ba.notes}</div>}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Committee Members Summary */}
            <div className="pt-2 border-t border-[#E2E8F0]">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                <h3 className="font-display font-bold text-sm text-[#0F295C] flex items-center gap-2">
                  <Users className="w-4 h-4 text-[#1D4ED8]" />
                  Susunan Panitia Pelaksana PAS ({filteredCommitteeMembers.length} Orang ·{' '}
                  {summary.activeCommitteeMembers} Aktif)
                </h3>
                <button
                  type="button"
                  onClick={() => onNavigateTab('committee')}
                  className="text-xs font-semibold text-[#1D4ED8] hover:underline"
                >
                  Kelola Panitia
                </button>
              </div>
              <div className="overflow-x-auto rounded-xl border border-[#DCE5F2]">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#F8FAFC] text-[#0F295C] font-bold border-b border-[#DCE5F2]">
                      <th className="py-2 px-3 w-10 text-center">No</th>
                      <th className="py-2 px-3">Nama Panitia</th>
                      <th className="py-2 px-3">NIP</th>
                      <th className="py-2 px-3">Jabatan Kepanitiaan</th>
                      <th className="py-2 px-3">Tugas Utama</th>
                      <th className="py-2 px-3 text-center">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF2F7] tabular-nums">
                    {filteredCommitteeMembers.map((cm, idx) => (
                      <tr key={cm.id} className="hover:bg-[#F8FAFF]">
                        <td className="py-2 px-3 text-center font-mono text-[#64748B]">
                          {idx + 1}
                        </td>
                        <td className="py-2 px-3 font-bold text-[#0F295C]">{cm.nama}</td>
                        <td className="py-2 px-3 font-mono text-[#475569]">{cm.nip || '-'}</td>
                        <td className="py-2 px-3 text-[#1E293B]">{cm.jabatan}</td>
                        <td className="py-2 px-3 text-[#475569]">{cm.tugas}</td>
                        <td className="py-2 px-3 text-center">
                          <span
                            className={`font-semibold ${
                              cm.status === 'Aktif' ? 'text-[#16A34A]' : 'text-[#64748B]'
                            }`}
                          >
                            {cm.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Proctor Duty Detail & Manual Substitution Modal */}
      {detailProctor && (
        <div className="fixed inset-0 z-50 bg-[#041434]/55 flex items-center justify-center p-4">
          <div className="w-full max-w-4xl bg-white rounded-2xl border border-[#DCE5F2] shadow-2xl overflow-hidden flex flex-col max-h-[88vh]">
            <div className="px-5 py-3.5 bg-[#092F71] text-white flex items-center justify-between gap-3">
              <div>
                <h3 className="font-display font-bold text-sm sm:text-base">
                  Rincian &amp; Edit Tugas Mengawas · Kode {String(detailProctor.code).padStart(2, '0')} —{' '}
                  {detailProctor.nama}
                </h3>
                <p className="text-[11px] text-[#DCE8FF]">
                  NIP. {detailProctor.nip} · Mapel Guru: {detailProctor.mataPelajaranGuru} · Total{' '}
                  {detailProctor.totalShifts}x mengawas pada {detailProctor.activeRoomCount} ruang
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailProctorCode(null)}
                aria-label="Tutup rincian"
                className="w-8 h-8 rounded-lg bg-white/15 hover:bg-white/25 flex items-center justify-center text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              {lastSwapNotice && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] px-3.5 py-2 text-xs text-[#1E3A8A]">
                  <span className="font-medium">{lastSwapNotice.message}</span>
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateMatrixSlot(
                        lastSwapNotice.sessionId,
                        lastSwapNotice.roomIdx,
                        lastSwapNotice.prevCode,
                        false,
                      );
                      setLastSwapNotice(null);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#93C5FD] bg-white hover:bg-[#DBEAFE] text-[#1D4ED8] font-semibold whitespace-nowrap shrink-0"
                  >
                    <Undo2 className="w-3 h-3" />
                    Urungkan
                  </button>
                </div>
              )}

              <div className="text-xs text-[#475569] flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#E2E8F0]">
                <span>
                  Pilih pengawas pengganti pada kolom <strong className="text-[#0F295C]">Ganti Pengawas</strong> jika sesi tersebut digantikan oleh pengawas lain (hanya mengubah sesi &amp; ruang terkait).
                </span>
                {detailProctor.roomFrequencies.length > 0 && (
                  <div className="text-xs text-[#334155] flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="font-bold text-[#0F295C]">Rekap Ruang:</span>
                    {detailProctor.roomFrequencies.map((rf) => (
                      <span key={rf.roomLabel} className="font-mono">
                        {rf.roomLabel}: <strong>{rf.count}x</strong>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="overflow-x-auto rounded-xl border border-[#DCE5F2]">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#EEF4FC] text-[#0F295C] font-bold border-b border-[#D8E4F3]">
                      <th className="py-2 px-3 text-center w-10">No</th>
                      <th className="py-2 px-3">Hari &amp; Tanggal</th>
                      <th className="py-2 px-3 whitespace-nowrap">Jam</th>
                      <th className="py-2 px-3 text-center">Ruang</th>
                      <th className="py-2 px-3">Mata Pelajaran Ujian</th>
                      <th className="py-2 px-3 min-w-[235px]">Ganti Pengawas (Manual)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF2F7] tabular-nums">
                    {detailProctor.duties.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-8 text-center text-[#64748B]">
                          Pengawas ini tidak memiliki sesi tugas mengawas aktif (mungkin seluruh sesinya telah digantikan ke pengawas lain).
                        </td>
                      </tr>
                    ) : (
                      detailProctor.duties.map((d, idx) => {
                        const assignedMap = sessionAssignedRooms.get(d.sessionId);
                        return (
                          <tr key={`${d.sessionId}-${d.roomNo}`} className="hover:bg-[#F8FAFF]">
                            <td className="py-2 px-3 text-center font-mono text-[#64748B]">
                              {idx + 1}
                            </td>
                            <td className="py-2 px-3 font-medium text-[#0F295C]">
                              Hari {d.dayNo} · {d.date}
                            </td>
                            <td className="py-2 px-3 font-mono whitespace-nowrap">{d.time}</td>
                            <td className="py-2 px-3 text-center font-mono font-bold text-[#1D4ED8]">
                              {d.roomLabel}
                            </td>
                            <td className="py-2 px-3 text-[#1E293B]">
                              <div>{d.subjects.join(', ') || 'Sesuai Jadwal PAS'}</div>
                              {d.classes.length > 0 && (
                                <div className="text-[10.5px] text-[#64748B]">
                                  Kelas: {d.classes.join(', ')}
                                </div>
                              )}
                            </td>
                            <td className="py-2 px-3">
                              <select
                                value={String(detailProctor.code)}
                                aria-label={`Ganti pengawas ${d.roomLabel} Hari ${d.dayNo} ${d.time}`}
                                onChange={(e) => {
                                  const nextCode = e.target.value ? Number(e.target.value) : null;
                                  handleManualReplaceProctor(
                                    d.sessionId,
                                    d.roomNo - 1,
                                    detailProctor.code,
                                    nextCode,
                                    `Hari ${d.dayNo} (${d.time}) ${d.roomLabel}`,
                                  );
                                }}
                                className="w-full px-2.5 py-1.5 rounded-lg border border-[#CBD5E1] bg-white hover:border-[#2563EB] text-xs font-medium text-[#0F172A] focus:outline-none focus:border-[#2563EB]"
                              >
                                <option value="">— Kosongkan Slot Ruang Ini</option>
                                {sortedProctors.map((candidate) => {
                                  const otherRoom = assignedMap?.get(candidate.code);
                                  const isBusyElsewhere =
                                    otherRoom !== undefined && otherRoom !== d.roomNo;
                                  const candMapel = proctorMapelByCode.get(candidate.code) ?? '';
                                  const hasMapelClash = doesTeacherSubjectClashWithExam(
                                    candMapel,
                                    d.subjects,
                                  );
                                  const suffixParts: string[] = [];
                                  if (isBusyElsewhere) {
                                    suffixParts.push(
                                      `Bentrok R.${String(otherRoom).padStart(2, '0')}`,
                                    );
                                  }
                                  if (hasMapelClash) suffixParts.push('Mapel sama');
                                  if (candidate.status !== 'Aktif') suffixParts.push('Tidak Aktif');

                                  return (
                                    <option key={candidate.id} value={String(candidate.code)}>
                                      {String(candidate.code).padStart(2, '0')} — {candidate.nama}
                                      {suffixParts.length > 0
                                        ? ` (${suffixParts.join(', ')})`
                                        : ''}
                                    </option>
                                  );
                                })}
                              </select>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Session-by-Session Matrix Slot Manual Editor Modal */}
      {matrixEditorOpen && (
        <div className="fixed inset-0 z-50 bg-[#041434]/55 flex items-center justify-center p-4">
          <div className="w-full max-w-6xl bg-white rounded-2xl border border-[#DCE5F2] shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="px-5 py-3.5 bg-[#092F71] text-white flex items-center justify-between gap-3 shrink-0">
              <div>
                <h3 className="font-display font-bold text-sm sm:text-base">
                  Edit Manual Pengawas per Sesi &amp; Ruang (Matriks Tugas)
                </h3>
                <p className="text-[11px] text-[#DCE8FF]">
                  Ubah kode pengawas di ruangan tertentu untuk penggantian manual tanpa menggeser jadwal sesi lainnya.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMatrixEditorOpen(false)}
                aria-label="Tutup editor matriks"
                className="w-8 h-8 rounded-lg bg-white/15 hover:bg-white/25 flex items-center justify-center text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-5 py-3 border-b border-[#E2E8F0] bg-[#F8FAFC] flex flex-wrap items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setMatrixEditorDayIso('')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  matrixEditorDayIso === ''
                    ? 'bg-[#1D4ED8] text-white'
                    : 'bg-white border border-[#CBD5E1] text-[#334155] hover:bg-[#EFF6FF]'
                }`}
              >
                Semua Hari ({orderedMatrixGroups.length})
              </button>
              {orderedMatrixGroups.map((g) => (
                <button
                  key={g.iso}
                  type="button"
                  onClick={() => setMatrixEditorDayIso(g.iso)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                    matrixEditorDayIso === g.iso
                      ? 'bg-[#1D4ED8] text-white'
                      : 'bg-white border border-[#CBD5E1] text-[#334155] hover:bg-[#EFF6FF]'
                  }`}
                >
                  H{g.dayNo} · {g.shortDate}
                </button>
              ))}
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              {lastSwapNotice && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] px-3.5 py-2 text-xs text-[#1E3A8A]">
                  <span className="font-medium">{lastSwapNotice.message}</span>
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateMatrixSlot(
                        lastSwapNotice.sessionId,
                        lastSwapNotice.roomIdx,
                        lastSwapNotice.prevCode,
                        false,
                      );
                      setLastSwapNotice(null);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#93C5FD] bg-white hover:bg-[#DBEAFE] text-[#1D4ED8] font-semibold whitespace-nowrap shrink-0"
                  >
                    <Undo2 className="w-3 h-3" />
                    Urungkan
                  </button>
                </div>
              )}

              {orderedMatrixGroups
                .filter((g) => !matrixEditorDayIso || g.iso === matrixEditorDayIso)
                .map((g) => (
                  <div key={g.iso} className="space-y-2.5">
                    <div className="text-xs font-bold text-[#0F295C] border-b border-[#E2E8F0] pb-1.5">
                      Hari ke-{g.dayNo} · {g.date} ({g.sessions.length} Sesi)
                    </div>
                    {g.sessions.map((sess) => {
                      const meta = describeMatrixSession(sess, scheduleEntries);
                      const assignedMap = sessionAssignedRooms.get(sess.id);
                      const roomCountOccurrences = new Map<number, number>();
                      sess.rooms.forEach((c) => {
                        if (c !== null && c !== undefined) {
                          roomCountOccurrences.set(c, (roomCountOccurrences.get(c) ?? 0) + 1);
                        }
                      });
                      return (
                        <div
                          key={sess.id}
                          className="rounded-xl border border-[#DCE5F2] overflow-hidden"
                        >
                          <div className="px-3.5 py-2 bg-[#EEF4FC] border-b border-[#D8E4F3] flex flex-wrap items-center justify-between gap-2 text-xs">
                            <span className="font-bold text-[#0F295C]">
                              Jam ke-{sess.jamKe} ·{' '}
                              <span className="font-mono">{sess.time} WITA</span>
                            </span>
                            <span className="text-[#1D4ED8] font-medium">
                              {meta.summaryLabel || 'Sesuai Jadwal PAS'}
                            </span>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 divide-y sm:divide-y-0 sm:gap-px bg-[#E2E8F0]">
                            {sess.rooms.map((code, rIdx) => {
                              const roomNo = rIdx + 1;
                              const roomMatch = matchSubjectsForSlot(
                                sess.date,
                                sess.time,
                                schedulesMap,
                                roomNo,
                                students,
                              );
                              const isConflict =
                                code !== null && (roomCountOccurrences.get(code) ?? 0) > 1;
                              const curMapel =
                                code !== null ? proctorMapelByCode.get(code) ?? '' : '';
                              const hasMapelClash =
                                code !== null &&
                                doesTeacherSubjectClashWithExam(curMapel, roomMatch.subjects);

                              return (
                                <div
                                  key={rIdx}
                                  className={`p-2.5 space-y-1.5 text-xs ${
                                    isConflict
                                      ? 'bg-[#FEF2F2]'
                                      : code === null && roomMatch.subjects.length > 0
                                        ? 'bg-[#FFF7ED]'
                                        : code === null
                                          ? 'bg-[#F8FAFC]'
                                          : 'bg-white'
                                  }`}
                                >
                                  <div className="flex items-center justify-between gap-1">
                                    <span className="font-mono font-bold text-[#0F295C]">
                                      R.{String(roomNo).padStart(2, '0')}
                                    </span>
                                    <span className="text-[10.5px] text-[#64748B] truncate max-w-[130px]">
                                      {roomMatch.subjects.join(', ') || 'Tidak ada ujian'}
                                    </span>
                                  </div>
                                  <select
                                    value={code !== null ? String(code) : ''}
                                    aria-label={`Pengawas ${sess.date} Jam ${sess.jamKe} Ruang ${roomNo}`}
                                    onChange={(e) => {
                                      const nextCode = e.target.value
                                        ? Number(e.target.value)
                                        : null;
                                      handleManualReplaceProctor(
                                        sess.id,
                                        rIdx,
                                        code,
                                        nextCode,
                                        `H${g.dayNo} Jam ${sess.jamKe} R.${String(roomNo).padStart(2, '0')}`,
                                      );
                                    }}
                                    className={`w-full px-2 py-1.5 rounded-lg border text-[11.5px] font-medium bg-white focus:outline-none focus:border-[#2563EB] ${
                                      isConflict
                                        ? 'border-[#EF4444] text-[#991B1B]'
                                        : 'border-[#CBD5E1] text-[#0F172A]'
                                    }`}
                                  >
                                    <option value="">— Kosong / Tidak Ada Ujian</option>
                                    {sortedProctors.map((candidate) => {
                                      const otherRoom = assignedMap?.get(candidate.code);
                                      const busyOther =
                                        otherRoom !== undefined && otherRoom !== roomNo;
                                      return (
                                        <option key={candidate.id} value={String(candidate.code)}>
                                          {String(candidate.code).padStart(2, '0')} —{' '}
                                          {candidate.nama}
                                          {busyOther
                                            ? ` (Bentrok R.${String(otherRoom).padStart(2, '0')})`
                                            : ''}
                                        </option>
                                      );
                                    })}
                                  </select>
                                  {(isConflict || hasMapelClash) && (
                                    <div className="text-[10px] font-semibold text-[#B91C1C]">
                                      {isConflict
                                        ? 'Bentrok di 2 ruang pada jam yang sama'
                                        : 'Mapel guru sama dengan ujian ruang ini'}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
