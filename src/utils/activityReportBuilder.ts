import type { CommitteeMember } from '../data/committeeData';
import type { ScheduleRow, StudentRecord } from '../data/pasData';
import type { ProctorMatrixSession, ProctorRecord } from '../data/proctorData';
import type { TeacherRecord } from '../data/teacherData';
import type { BeritaAcaraRecord } from './beritaAcaraStore';
import {
  compareNumericStrings,
  extractClassTier,
  formatParticipantNo,
  normalizeRoomLabel,
} from './deskStickerBuilder';
import {
  describeMatrixSession,
  doesTeacherSubjectClashWithExam,
  getProctorDutyList,
  isTeacherEligibleForProctor,
  type ProctorDutyItem,
} from './proctorStore';
import { parseStartMinutes, summarizeClassesLabel, toIsoDateKey, type ExamScheduleEntry } from './scheduleStore';

export interface RoomActivityReportRow {
  roomNo: number;
  roomLabel: string;
  studentCount: number;
  deskCount: number;
  tierCounts: { X: number; XI: number; XII: number; lain: number };
  classes: string[];
  classesLabel: string;
  noRangeLabel: string;
  examSessionCount: number;
  proctorAssignCount: number;
  uniqueProctorCodes: number[];
  baCount: number;
  baRegisteredTotal: number;
  baPresentTotal: number;
  baAbsentTotal: number;
  baNoteCount: number;
}

export interface ClassActivityReportRow {
  kelas: string;
  tier: string;
  studentCount: number;
  rooms: string[];
  noRangeLabel: string;
  examSubjectCount: number;
}

export interface SubjectActivityReportRow {
  subject: string;
  sessionCount: number;
  dayCount: number;
  dates: string[];
  dateRangeLabel: string;
  tiers: string[];
  classes: string[];
  classesLabel: string;
  participantCount: number;
  teacherCount: number;
  teacherNames: string[];
}

export interface DayActivityReportRow {
  dayNo: number;
  isoDate: string;
  dateLabel: string;
  sessionCount: number;
  activeRoomSlots: number;
  subjects: string[];
  proctorCodesUsed: number;
}

export interface ProctorRoomFrequency {
  roomNo: number;
  roomLabel: string;
  count: number;
}

export interface ProctorActivityReportRow {
  code: number;
  proctorId: string;
  nama: string;
  nip: string;
  status: ProctorRecord['status'];
  teacherNoUrut: number | null;
  jabatan: string;
  statusKepegawaian: string;
  mataPelajaranGuru: string;
  totalShifts: number;
  activeRoomCount: number;
  roomFrequencies: ProctorRoomFrequency[];
  roomsSummary: string;
  daysSummary: string;
  subjectsSupervised: string[];
  subjectClashCount: number;
  duties: ProctorDutyItem[];
}

export interface ActivityReportSummary {
  totalStudents: number;
  tierCounts: { X: number; XI: number; XII: number };
  totalClasses: number;
  totalRooms: number;
  totalDesks: number;
  totalCommitteeMembers: number;
  activeCommitteeMembers: number;
  totalTeachers: number;
  activeTeachers: number;
  nonProctorTeachers: number;
  totalProctors: number;
  activeProctors: number;
  inactiveProctors: number;
  totalScheduleEntries: number;
  activeScheduleEntries: number;
  inactiveScheduleEntries: number;
  uniqueSubjectsCount: number;
  examDaysCount: number;
  matrixSessionsCount: number;
  totalProctorShifts: number;
  unassignedActiveRoomSlots: number;
  avgShiftsPerProctor: number;
  subjectClashTotal: number;
  totalBeritaAcara: number;
  customBeritaAcaraCount: number;
  baRegisteredTotal: number;
  baPresentTotal: number;
  baAbsentTotal: number;
  attendanceRatePct: number;
  baWithNotesCount: number;
}

export interface ActivityReportData {
  summary: ActivityReportSummary;
  roomRows: RoomActivityReportRow[];
  classRows: ClassActivityReportRow[];
  subjectRows: SubjectActivityReportRow[];
  dayRows: DayActivityReportRow[];
  proctorRows: ProctorActivityReportRow[];
  incidentBaRows: BeritaAcaraRecord[];
}

export interface BuildActivityReportInput {
  students: StudentRecord[];
  teachers: TeacherRecord[];
  committeeMembers: CommitteeMember[];
  scheduleEntries: ExamScheduleEntry[];
  schedulesMap: Record<string, ScheduleRow[]>;
  proctors: ProctorRecord[];
  proctorMatrix: ProctorMatrixSession[];
  beritaAcaraRecords: BeritaAcaraRecord[];
}

export function buildActivityReport(input: BuildActivityReportInput): ActivityReportData {
  const {
    students,
    teachers,
    committeeMembers,
    scheduleEntries,
    schedulesMap,
    proctors,
    proctorMatrix,
    beritaAcaraRecords,
  } = input;

  // 1. Students by Room & by Class
  const roomStudentsMap = new Map<string, StudentRecord[]>();
  const classStudentsMap = new Map<string, StudentRecord[]>();
  const tierTotals = { X: 0, XI: 0, XII: 0 };

  for (const st of students) {
    const rLabel = normalizeRoomLabel(st.ruang);
    if (!roomStudentsMap.has(rLabel)) roomStudentsMap.set(rLabel, []);
    roomStudentsMap.get(rLabel)!.push(st);

    const kLabel = st.kelas.trim() || '-';
    if (!classStudentsMap.has(kLabel)) classStudentsMap.set(kLabel, []);
    classStudentsMap.get(kLabel)!.push(st);

    const tier = extractClassTier(st.kelas);
    if (tier === 'X') tierTotals.X += 1;
    else if (tier === 'XI') tierTotals.XI += 1;
    else if (tier === 'XII') tierTotals.XII += 1;
  }

  // Matrix usage per roomNo (1..10) & day counts
  const roomSessionSet = new Map<number, Set<string>>();
  const roomProctorCodeSet = new Map<number, Set<number>>();
  const roomProctorAssignCount = new Map<number, number>();
  for (let r = 1; r <= 10; r += 1) {
    roomSessionSet.set(r, new Set());
    roomProctorCodeSet.set(r, new Set());
    roomProctorAssignCount.set(r, 0);
  }

  const orderedMatrix = [...proctorMatrix].sort((a, b) => {
    const isoA = toIsoDateKey(a.date);
    const isoB = toIsoDateKey(b.date);
    if (isoA !== isoB) return isoA.localeCompare(isoB);
    return parseStartMinutes(a.time) - parseStartMinutes(b.time);
  });

  for (const sess of orderedMatrix) {
    sess.rooms.forEach((code, rIdx) => {
      const rNo = rIdx + 1;
      if (code !== null && code !== undefined) {
        roomSessionSet.get(rNo)?.add(sess.id);
        roomProctorCodeSet.get(rNo)?.add(code);
        roomProctorAssignCount.set(rNo, (roomProctorAssignCount.get(rNo) ?? 0) + 1);
      }
    });
  }

  // Berita Acara aggregation per roomNo
  const baByRoomNo = new Map<number, BeritaAcaraRecord[]>();
  let customBeritaAcaraCount = 0;
  let baRegisteredTotal = 0;
  let baPresentTotal = 0;
  let baAbsentTotal = 0;
  let baWithNotesCount = 0;
  const incidentBaRows: BeritaAcaraRecord[] = [];

  for (const ba of beritaAcaraRecords) {
    const rNo = ba.roomNo || Number(String(ba.roomLabel).replace(/\D/g, '')) || 0;
    if (!baByRoomNo.has(rNo)) baByRoomNo.set(rNo, []);
    baByRoomNo.get(rNo)!.push(ba);

    if (ba.hasCustomOverride) customBeritaAcaraCount += 1;
    baRegisteredTotal += ba.registeredCount;
    baPresentTotal += ba.presentCount;
    baAbsentTotal += ba.absentCount;
    const hasNotes = Boolean(ba.notes && ba.notes.trim() !== '');
    if (hasNotes) baWithNotesCount += 1;
    if (ba.absentCount > 0 || hasNotes || ba.hasCustomOverride) {
      incidentBaRows.push(ba);
    }
  }

  const sortedRoomLabels = [...roomStudentsMap.keys()].sort(compareNumericStrings);
  const roomRows: RoomActivityReportRow[] = sortedRoomLabels.map((roomLabel) => {
    const list = [...(roomStudentsMap.get(roomLabel) ?? [])].sort((a, b) =>
      compareNumericStrings(a.no, b.no),
    );
    const roomNo = Number(roomLabel.replace(/\D/g, '')) || 0;
    const tierCounts = { X: 0, XI: 0, XII: 0, lain: 0 };
    const classesSet = new Set<string>();
    for (const st of list) {
      const tier = extractClassTier(st.kelas);
      if (tier === 'X') tierCounts.X += 1;
      else if (tier === 'XI') tierCounts.XI += 1;
      else if (tier === 'XII') tierCounts.XII += 1;
      else tierCounts.lain += 1;
      if (st.kelas.trim()) classesSet.add(st.kelas.trim());
    }
    const classes = [...classesSet].sort(compareNumericStrings);
    const firstNo = list.length > 0 ? formatParticipantNo(list[0].no) : '-';
    const lastNo = list.length > 0 ? formatParticipantNo(list[list.length - 1].no) : '-';
    const baList = baByRoomNo.get(roomNo) ?? [];
    const baNoteCount = baList.filter((b) => Boolean(b.notes && b.notes.trim())).length;

    return {
      roomNo,
      roomLabel,
      studentCount: list.length,
      deskCount: Math.ceil(list.length / 2),
      tierCounts,
      classes,
      classesLabel: classes.length > 0 ? classes.join(', ') : '-',
      noRangeLabel: list.length === 0 ? '-' : list.length === 1 ? firstNo : `${firstNo} – ${lastNo}`,
      examSessionCount:
        baList.length > 0
          ? baList.length
          : roomNo >= 1 && roomNo <= 10
            ? (roomSessionSet.get(roomNo)?.size ?? 0)
            : 0,
      proctorAssignCount:
        roomNo >= 1 && roomNo <= 10 ? (roomProctorAssignCount.get(roomNo) ?? 0) : 0,
      uniqueProctorCodes:
        roomNo >= 1 && roomNo <= 10
          ? [...(roomProctorCodeSet.get(roomNo) ?? new Set())].sort((a, b) => a - b)
          : [],
      baCount: baList.length,
      baRegisteredTotal: baList.reduce((acc, b) => acc + b.registeredCount, 0),
      baPresentTotal: baList.reduce((acc, b) => acc + b.presentCount, 0),
      baAbsentTotal: baList.reduce((acc, b) => acc + b.absentCount, 0),
      baNoteCount,
    };
  });

  const classRows: ClassActivityReportRow[] = [...classStudentsMap.entries()]
    .sort(([a], [b]) => compareNumericStrings(a, b))
    .map(([kelas, list]) => {
      const sortedList = [...list].sort((a, b) => compareNumericStrings(a.no, b.no));
      const rooms = [...new Set(list.map((s) => normalizeRoomLabel(s.ruang)))].sort(
        compareNumericStrings,
      );
      const firstNo = sortedList.length > 0 ? formatParticipantNo(sortedList[0].no) : '-';
      const lastNo =
        sortedList.length > 0
          ? formatParticipantNo(sortedList[sortedList.length - 1].no)
          : '-';
      return {
        kelas,
        tier: extractClassTier(kelas) || '-',
        studentCount: list.length,
        rooms,
        noRangeLabel:
          sortedList.length === 0
            ? '-'
            : sortedList.length === 1
              ? firstNo
              : `${firstNo} – ${lastNo}`,
        examSubjectCount: (schedulesMap[kelas] ?? []).length,
      };
    });

  // 2. Subjects & Days from active Schedule Entries
  const activeSchedules = scheduleEntries.filter((e) => e.status === 'Aktif');
  const inactiveSchedules = scheduleEntries.length - activeSchedules.length;

  const subjectAccMap = new Map<
    string,
    {
      subject: string;
      sessionKeys: Set<string>;
      isoDateSet: Set<string>;
      dateLabelsByIso: Map<string, string>;
      classesSet: Set<string>;
      tiersSet: Set<string>;
    }
  >();

  for (const entry of activeSchedules) {
    const subj = entry.subject.trim();
    if (!subj) continue;
    const key = subj.toLowerCase();
    if (!subjectAccMap.has(key)) {
      subjectAccMap.set(key, {
        subject: subj,
        sessionKeys: new Set(),
        isoDateSet: new Set(),
        dateLabelsByIso: new Map(),
        classesSet: new Set(),
        tiersSet: new Set(),
      });
    }
    const acc = subjectAccMap.get(key)!;
    const iso = toIsoDateKey(entry.date);
    acc.sessionKeys.add(`${iso}||${parseStartMinutes(entry.time)}`);
    acc.isoDateSet.add(iso);
    if (!acc.dateLabelsByIso.has(iso)) acc.dateLabelsByIso.set(iso, entry.date);
    for (const c of entry.classes) {
      const clean = c.trim();
      if (!clean) continue;
      acc.classesSet.add(clean);
      const tier = extractClassTier(clean);
      if (tier) acc.tiersSet.add(tier);
    }
  }

  const tierSortOrder = ['X', 'XI', 'XII'];
  const subjectRows: SubjectActivityReportRow[] = [...subjectAccMap.values()]
    .map((acc) => {
      const sortedIsos = [...acc.isoDateSet].sort();
      const dates = sortedIsos.map((iso) => acc.dateLabelsByIso.get(iso) ?? iso);
      const classes = [...acc.classesSet].sort(compareNumericStrings);
      const tiers = [...acc.tiersSet].sort((a, b) => {
        const ia = tierSortOrder.indexOf(a);
        const ib = tierSortOrder.indexOf(b);
        if (ia !== -1 && ib !== -1) return ia - ib;
        return a.localeCompare(b, 'id');
      });

      let participantCount = 0;
      for (const cls of classes) {
        participantCount += classStudentsMap.get(cls)?.length ?? 0;
      }

      const matchingTeachers = teachers.filter(
        (t) =>
          t.mataPelajaran &&
          doesTeacherSubjectClashWithExam(t.mataPelajaran, [acc.subject]),
      );

      return {
        subject: acc.subject,
        sessionCount: acc.sessionKeys.size,
        dayCount: sortedIsos.length,
        dates,
        dateRangeLabel:
          dates.length === 0
            ? '-'
            : dates.length === 1
              ? dates[0]
              : `${dates[0]} – ${dates[dates.length - 1]}`,
        tiers,
        classes,
        classesLabel: summarizeClassesLabel(classes),
        participantCount,
        teacherCount: matchingTeachers.length,
        teacherNames: matchingTeachers.map((t) => t.nama),
      };
    })
    .sort((a, b) => a.subject.localeCompare(b.subject, 'id'));

  // Day breakdown from scheduleEntries + matrix
  const dayGroupMap = new Map<
    string,
    {
      iso: string;
      dateLabel: string;
      sessionKeys: Set<string>;
      subjects: Set<string>;
      activeRoomSlots: number;
      proctorCodes: Set<number>;
    }
  >();

  for (const entry of activeSchedules) {
    const iso = toIsoDateKey(entry.date);
    if (!dayGroupMap.has(iso)) {
      dayGroupMap.set(iso, {
        iso,
        dateLabel: entry.date,
        sessionKeys: new Set(),
        subjects: new Set(),
        activeRoomSlots: 0,
        proctorCodes: new Set(),
      });
    }
    const dg = dayGroupMap.get(iso)!;
    dg.sessionKeys.add(`${iso}||${parseStartMinutes(entry.time)}`);
    if (entry.subject.trim()) dg.subjects.add(entry.subject.trim());
  }

  for (const sess of orderedMatrix) {
    const iso = toIsoDateKey(sess.date);
    if (!dayGroupMap.has(iso)) {
      dayGroupMap.set(iso, {
        iso,
        dateLabel: sess.date,
        sessionKeys: new Set(),
        subjects: new Set(),
        activeRoomSlots: 0,
        proctorCodes: new Set(),
      });
    }
    const dg = dayGroupMap.get(iso)!;
    dg.sessionKeys.add(`${iso}||${parseStartMinutes(sess.time)}`);
    const meta = describeMatrixSession(sess, activeSchedules);
    for (const s of meta.subjects) dg.subjects.add(s);
    for (const code of sess.rooms) {
      if (code !== null && code !== undefined) {
        dg.activeRoomSlots += 1;
        dg.proctorCodes.add(code);
      }
    }
  }

  const dayRows: DayActivityReportRow[] = [...dayGroupMap.entries()]
    .sort(([isoA], [isoB]) => isoA.localeCompare(isoB))
    .map(([, dg], idx) => ({
      dayNo: idx + 1,
      isoDate: dg.iso,
      dateLabel: dg.dateLabel,
      sessionCount: dg.sessionKeys.size,
      activeRoomSlots: dg.activeRoomSlots,
      subjects: [...dg.subjects],
      proctorCodesUsed: dg.proctorCodes.size,
    }));

  // 3. Proctor workload breakdown linked to Data Guru
  const teacherById = new Map<string, TeacherRecord>();
  const teacherByName = new Map<string, TeacherRecord>();
  for (const t of teachers) {
    teacherById.set(t.id, t);
    const norm = t.nama.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (norm) teacherByName.set(norm, t);
  }

  const sortedProctors = [...proctors].sort((a, b) => a.code - b.code);
  let totalProctorShifts = 0;
  let subjectClashTotal = 0;

  const proctorRows: ProctorActivityReportRow[] = sortedProctors.map((p) => {
    const normName = p.nama.toLowerCase().replace(/[^a-z0-9]/g, '');
    const teacher =
      (p.teacherId ? teacherById.get(p.teacherId) : undefined) ??
      teacherByName.get(normName);

    const duties = getProctorDutyList(
      p.code,
      orderedMatrix,
      schedulesMap,
      undefined,
      undefined,
      students,
    );

    const freqMap = new Map<number, number>();
    const daySet = new Set<number>();
    const subjSet = new Set<string>();
    let clashCount = 0;
    const teacherMapel = teacher?.mataPelajaran || p.mataPelajaran || '-';

    for (const d of duties) {
      freqMap.set(d.roomNo, (freqMap.get(d.roomNo) ?? 0) + 1);
      daySet.add(d.dayNo);
      for (const s of d.subjects) subjSet.add(s);
      if (teacherMapel !== '-' && doesTeacherSubjectClashWithExam(teacherMapel, d.subjects)) {
        clashCount += 1;
      }
    }

    const roomFrequencies: ProctorRoomFrequency[] = [...freqMap.entries()]
      .sort(([rA], [rB]) => rA - rB)
      .map(([roomNo, count]) => ({
        roomNo,
        roomLabel: `R.${String(roomNo).padStart(2, '0')}`,
        count,
      }));

    totalProctorShifts += duties.length;
    subjectClashTotal += clashCount;

    const nipDisplay =
      teacher?.nip && teacher.nip !== '-'
        ? teacher.nip
        : p.nip || `KODE-${String(p.code).padStart(2, '0')}`;

    return {
      code: p.code,
      proctorId: p.id,
      nama: p.nama,
      nip: nipDisplay,
      status: p.status,
      teacherNoUrut: teacher?.noUrut ?? null,
      jabatan: teacher?.jabatan ?? 'Guru Mata Pelajaran',
      statusKepegawaian: teacher?.statusKepegawaian ?? '-',
      mataPelajaranGuru: teacherMapel,
      totalShifts: duties.length,
      activeRoomCount: roomFrequencies.length,
      roomFrequencies,
      roomsSummary:
        roomFrequencies.length === 0
          ? '-'
          : roomFrequencies.map((rf) => `${rf.roomLabel} (${rf.count}x)`).join(', '),
      daysSummary:
        daySet.size === 0
          ? '-'
          : [...daySet]
              .sort((a, b) => a - b)
              .map((d) => `H${d}`)
              .join(', '),
      subjectsSupervised: [...subjSet],
      subjectClashCount: clashCount,
      duties,
    };
  });

  // Count active rooms in matrix slots that currently have null (unassigned)
  let unassignedActiveRoomSlots = 0;
  const roomToClasses = new Map<number, Set<string>>();
  for (let r = 1; r <= 10; r += 1) roomToClasses.set(r, new Set());
  for (const st of students) {
    const rNum = Number(normalizeRoomLabel(st.ruang).replace(/\D/g, ''));
    if (rNum >= 1 && rNum <= 10 && st.kelas.trim()) {
      roomToClasses.get(rNum)!.add(st.kelas.trim());
    }
  }
  for (const sess of orderedMatrix) {
    const iso = toIsoDateKey(sess.date);
    const startMin = parseStartMinutes(sess.time);
    const activeClasses = new Set<string>();
    for (const e of activeSchedules) {
      if (toIsoDateKey(e.date) !== iso) continue;
      if (Math.abs(parseStartMinutes(e.time) - startMin) > 15) continue;
      for (const c of e.classes) if (c.trim()) activeClasses.add(c.trim());
    }
    for (let rIdx = 0; rIdx < 10; rIdx += 1) {
      if (sess.rooms[rIdx] !== null && sess.rooms[rIdx] !== undefined) continue;
      const rClasses = roomToClasses.get(rIdx + 1) ?? new Set();
      let hasExam = false;
      for (const cls of rClasses) {
        if (activeClasses.has(cls)) {
          hasExam = true;
          break;
        }
      }
      if (hasExam) unassignedActiveRoomSlots += 1;
    }
  }

  const activeProctors = proctors.filter((p) => p.status === 'Aktif').length;
  const activeTeachers = teachers.filter((t) => t.status === 'Aktif').length;
  const nonProctorTeachers = teachers.filter((t) => !isTeacherEligibleForProctor(t)).length;
  const activeCommitteeMembers = committeeMembers.filter((m) => m.status === 'Aktif').length;

  const attendanceRatePct =
    baRegisteredTotal > 0 ? Math.round((baPresentTotal / baRegisteredTotal) * 1000) / 10 : 100;

  return {
    summary: {
      totalStudents: students.length,
      tierCounts: tierTotals,
      totalClasses: classRows.length,
      totalRooms: roomRows.length,
      totalDesks: roomRows.reduce((acc, r) => acc + r.deskCount, 0),
      totalCommitteeMembers: committeeMembers.length,
      activeCommitteeMembers,
      totalTeachers: teachers.length,
      activeTeachers,
      nonProctorTeachers,
      totalProctors: proctors.length,
      activeProctors,
      inactiveProctors: proctors.length - activeProctors,
      totalScheduleEntries: scheduleEntries.length,
      activeScheduleEntries: activeSchedules.length,
      inactiveScheduleEntries: inactiveSchedules,
      uniqueSubjectsCount: subjectRows.length,
      examDaysCount: dayRows.length,
      matrixSessionsCount: orderedMatrix.length,
      totalProctorShifts,
      unassignedActiveRoomSlots,
      avgShiftsPerProctor:
        proctors.length > 0
          ? Math.round((totalProctorShifts / proctors.length) * 10) / 10
          : 0,
      subjectClashTotal,
      totalBeritaAcara: beritaAcaraRecords.length,
      customBeritaAcaraCount,
      baRegisteredTotal,
      baPresentTotal,
      baAbsentTotal,
      attendanceRatePct,
      baWithNotesCount,
    },
    roomRows,
    classRows,
    subjectRows,
    dayRows,
    proctorRows,
    incidentBaRows,
  };
}

function escapeCsvCell(val: string | number): string {
  const str = String(val ?? '');
  if (/[",\n\r;]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildActivityReportCsv(
  section: 'rooms' | 'subjects' | 'proctors' | 'full',
  report: ActivityReportData,
  schoolName: string,
  academicYear: string,
): string {
  const lines: string[] = [];

  if (section === 'full') {
    lines.push(`LAPORAN KEGIATAN PENILAIAN AKHIR SEMESTER (PAS)`);
    lines.push(`Sekolah,${escapeCsvCell(schoolName)}`);
    lines.push(`Tahun Pelajaran,${escapeCsvCell(academicYear)}`);
    lines.push(`Total Peserta,${report.summary.totalStudents}`);
    lines.push(`Total Ruangan,${report.summary.totalRooms}`);
    lines.push(`Total Mapel Diujikan,${report.summary.uniqueSubjectsCount}`);
    lines.push(`Total Pengawas,${report.summary.totalProctors}`);
    lines.push(`Total Sesi Mengawas Terjadwal,${report.summary.totalProctorShifts}`);
    lines.push(`Total Berita Acara,${report.summary.totalBeritaAcara}`);
    lines.push('');
  }

  if (section === 'rooms' || section === 'full') {
    lines.push('REKAP PESERTA PER RUANGAN');
    lines.push(
      [
        'Ruangan',
        'Jumlah Peserta',
        'Jumlah Meja',
        'Kelas X',
        'Kelas XI',
        'Kelas XII',
        'Daftar Kelas',
        'Rentang No. Peserta',
        'Jumlah Sesi Ujian',
        'Total Penugasan Pengawas',
        'Hadir (Berita Acara)',
        'Tidak Hadir (Berita Acara)',
      ].join(','),
    );
    for (const r of report.roomRows) {
      lines.push(
        [
          r.roomLabel,
          r.studentCount,
          r.deskCount,
          r.tierCounts.X,
          r.tierCounts.XI,
          r.tierCounts.XII,
          r.classesLabel,
          r.noRangeLabel,
          r.examSessionCount,
          r.proctorAssignCount,
          r.baPresentTotal,
          r.baAbsentTotal,
        ]
          .map(escapeCsvCell)
          .join(','),
      );
    }
    lines.push('');
  }

  if (section === 'subjects' || section === 'full') {
    lines.push('REKAP MATA PELAJARAN DIUJIKAN');
    lines.push(
      [
        'No',
        'Mata Pelajaran',
        'Jumlah Sesi',
        'Jumlah Hari',
        'Tanggal Pelaksanaan',
        'Jenjang',
        'Kelas Peserta',
        'Estimasi Peserta',
        'Guru Pengampu di Data Guru',
      ].join(','),
    );
    report.subjectRows.forEach((s, idx) => {
      lines.push(
        [
          idx + 1,
          s.subject,
          s.sessionCount,
          s.dayCount,
          s.dateRangeLabel,
          s.tiers.join('/'),
          s.classesLabel,
          s.participantCount,
          s.teacherCount,
        ]
          .map(escapeCsvCell)
          .join(','),
      );
    });
    lines.push('');
  }

  if (section === 'proctors' || section === 'full') {
    lines.push('REKAP BEBAN MENGAWAS PENGAWAS');
    lines.push(
      [
        'Kode',
        'Nama Pengawas',
        'NIP',
        'Status',
        'Mapel Guru',
        'Total Kali Mengawas',
        'Jumlah Ruang Berbeda',
        'Rincian Ruang (Frekuensi)',
        'Hari Tugas',
        'Mapel Ujian Diawasi',
        'Bentrok Mapel',
      ].join(','),
    );
    for (const p of report.proctorRows) {
      lines.push(
        [
          String(p.code).padStart(2, '0'),
          p.nama,
          p.nip,
          p.status,
          p.mataPelajaranGuru,
          p.totalShifts,
          p.activeRoomCount,
          p.roomsSummary,
          p.daysSummary,
          p.subjectsSupervised.join('; '),
          p.subjectClashCount,
        ]
          .map(escapeCsvCell)
          .join(','),
      );
    }
  }

  return '\uFEFF' + lines.join('\r\n');
}
