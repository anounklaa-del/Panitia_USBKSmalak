import type { AvatarVariant } from '../components/CommitteeAvatars';
import { COMMITTEE_MASTER } from './committeeData';
import { PROCTORS_MASTER } from './proctorData';

export type TeacherEmploymentStatus = 'PNS' | 'PPPK' | 'GTT / Honorer' | 'P3K Paruh Waktu';
export type TeacherActiveStatus = 'Aktif' | 'Cuti / Tugas Belajar' | 'Nonaktif';
export type TeacherGender = 'L' | 'P';
export type TeacherRole =
  | 'Kepala Sekolah'
  | 'Wakil Kepala Sekolah'
  | 'Guru Mata Pelajaran'
  | 'Guru BK'
  | 'Wali Kelas'
  | 'Guru Pembina';

export interface TeacherRecord {
  id: string;
  noUrut: number;
  nama: string;
  nip: string;
  nuptk: string;
  jenisKelamin: TeacherGender;
  jabatan: TeacherRole;
  mataPelajaran: string;
  tugasTambahan: string;
  statusKepegawaian: TeacherEmploymentStatus;
  golongan: string;
  pendidikan: string;
  status: TeacherActiveStatus;
  avatarVariant: AvatarVariant;
}

export const TEACHER_ROLES: TeacherRole[] = [
  'Kepala Sekolah',
  'Wakil Kepala Sekolah',
  'Guru Mata Pelajaran',
  'Guru BK',
  'Wali Kelas',
  'Guru Pembina',
];

export const TEACHER_EMPLOYMENT_OPTIONS: TeacherEmploymentStatus[] = [
  'PNS',
  'PPPK',
  'GTT / Honorer',
  'P3K Paruh Waktu',
];

export const TEACHER_STATUS_OPTIONS: TeacherActiveStatus[] = [
  'Aktif',
  'Cuti / Tugas Belajar',
  'Nonaktif',
];

export const TEACHERS_STORAGE_KEY = 'pas_teachers_custom_v1';

const SUBJECT_POOL = [
  'Matematika',
  'Bahasa Indonesia',
  'Bahasa Inggris',
  'Pendidikan Pancasila',
  'Fisika',
  'Kimia',
  'Biologi',
  'Sejarah',
  'Geografi',
  'Sosiologi',
  'PJOK',
  'Seni Budaya',
  'Informatika',
  'Bahasa Arab / BTA',
];

const PNS_GRADES = ['IV/b', 'IV/a', 'III/d', 'III/c', 'III/b'];

function inferTeacherGender(nama: string): TeacherGender {
  const lower = nama.toLowerCase();
  if (
    lower.startsWith('hj.') ||
    lower.startsWith('dra.') ||
    lower.includes('fitriah') ||
    lower.includes('fitriani') ||
    lower.includes('siti') ||
    lower.includes('dewi') ||
    lower.includes('sri ') ||
    lower.includes('ida ') ||
    lower.includes('masitah') ||
    lower.includes('juwita') ||
    lower.includes('isna') ||
    lower.includes('arina') ||
    lower.includes('ayu') ||
    lower.includes('zaitun') ||
    lower.includes('rusi') ||
    lower.includes('raudhatul') ||
    lower.includes('rahimah') ||
    lower.includes('ani ') ||
    lower.includes('erie') ||
    lower.includes('nurhidayani') ||
    lower.includes('nurida') ||
    lower.includes('nurul') ||
    lower.includes('rahmawati') ||
    lower.includes('titien') ||
    lower.includes('titik') ||
    lower.includes('juhairiah') ||
    lower.includes('mursinah') ||
    lower.includes('suwarni')
  ) {
    return 'P';
  }
  return 'L';
}

function inferSubject(nama: string, idx: number): string {
  const lower = nama.toLowerCase();
  if (lower.includes('s.ag') || lower.includes('m.ag')) return 'Pendidikan Agama Islam';
  if (lower.includes(', st') || lower.includes('s.kom')) return 'Informatika / Prakarya';
  if (lower.includes(', se')) return 'Ekonomi';
  if (lower.includes('s.sos')) return 'Sosiologi';
  return SUBJECT_POOL[idx % SUBJECT_POOL.length];
}

function inferPendidikan(nama: string): string {
  const lower = nama.toLowerCase();
  if (lower.includes('m.pd') || lower.includes('mm') || lower.includes('m.si') || lower.includes('m.ag')) {
    return 'S2';
  }
  if (
    lower.includes('s.pd') ||
    lower.includes('s. pd') ||
    lower.includes('s.ag') ||
    lower.includes('s.kom') ||
    lower.includes('s.sos') ||
    lower.includes(', st') ||
    lower.includes(', se') ||
    lower.includes('drs.') ||
    lower.includes('dra.')
  ) {
    return 'S1';
  }
  return 'S1';
}

function generateSyntheticNip(index: number, status: TeacherEmploymentStatus): string {
  if (status === 'GTT / Honorer') return '-';
  const birthYear = 1969 + (index % 25);
  const birthMonth = String(((index * 3) % 12) + 1).padStart(2, '0');
  const birthDay = String(((index * 7) % 27) + 1).padStart(2, '0');
  const appointYear = status === 'PPPK' ? 2022 + (index % 3) : Math.min(2020, birthYear + 26);
  const seq = String(index + 1).padStart(3, '0');
  return `${birthYear}${birthMonth}${birthDay}${appointYear}01${seq.slice(-1)}00${seq.slice(-2)}`;
}

function generateNuptk(index: number): string {
  const prefix = String(1432 + ((index * 17) % 7800)).padStart(4, '0');
  const mid = String(7400 + ((index * 23) % 2400)).padStart(4, '0');
  const tail = String(10000000 + ((index * 397) % 89999999)).slice(0, 8);
  return `${prefix}${mid}${tail}`;
}

function normalizeNameKey(nama: string): string {
  return nama.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function buildInitialTeachersMaster(): TeacherRecord[] {
  const records: TeacherRecord[] = [];
  const seen = new Set<string>();

  const pushTeacher = (partial: Omit<TeacherRecord, 'id' | 'noUrut'>) => {
    const key = normalizeNameKey(partial.nama);
    if (!key || seen.has(key)) return;
    seen.add(key);
    const noUrut = records.length + 1;
    records.push({
      ...partial,
      id: `guru-${String(noUrut).padStart(3, '0')}`,
      noUrut,
    });
  };

  // 1. Kepala Sekolah SMA Negeri 1 Alalak
  pushTeacher({
    nama: 'Hj. Rusidah, S.Pd, M.Pd',
    nip: '196904151994122003',
    nuptk: '4747747649300012',
    jenisKelamin: 'P',
    jabatan: 'Kepala Sekolah',
    mataPelajaran: 'Manajemen Sekolah / Bahasa Indonesia',
    tugasTambahan: 'Penanggung Jawab PAS & Kepala Sekolah',
    statusKepegawaian: 'PNS',
    golongan: 'IV/b',
    pendidikan: 'S2',
    status: 'Aktif',
    avatarVariant: 'sekretaris',
  });

  // 2. Guru & Panitia Inti dari struktur panitia (non-duplikat)
  const committeeSubjects: Record<string, string> = {
    'Drs. H. Ahmad, M.Pd': 'Pendidikan Pancasila (PPKn)',
    'Dra. Siti Aminah': 'Bahasa Indonesia',
    'Muhammad, S.Pd': 'Matematika',
    'Dewi Lestari, S.Pd': 'Informatika / TIK',
    'Hj. Rahmawati, S.Pd': 'Biologi',
    'Agus Salim, S.Pd': 'PJOK',
    'Nurul Hidayah, S.Pd': 'Bahasa Inggris',
    'Bambang Sutrisno, S.Pd': 'Fisika',
  };

  for (const cm of COMMITTEE_MASTER) {
    // Skip pure TU/Teknisi non-teaching staff unless they are teaching staff in map
    const mapel = committeeSubjects[cm.nama];
    if (!mapel) continue;
    const isWakasek = cm.jabatan === 'Ketua Panitia' || cm.jabatan === 'Sekretaris';
    pushTeacher({
      nama: cm.nama,
      nip: cm.nip,
      nuptk: generateNuptk(records.length + 1),
      jenisKelamin: inferTeacherGender(cm.nama),
      jabatan: isWakasek ? 'Wakil Kepala Sekolah' : 'Guru Mata Pelajaran',
      mataPelajaran: mapel,
      tugasTambahan: `${cm.jabatan} PAS`,
      statusKepegawaian: 'PNS',
      golongan: isWakasek ? 'IV/a' : 'III/d',
      pendidikan: inferPendidikan(cm.nama),
      status: cm.status === 'Aktif' ? 'Aktif' : 'Nonaktif',
      avatarVariant: cm.avatarVariant,
    });
  }

  // 3. Seluruh 37 Guru Pengawas Sekolah (PROCTORS_MASTER)
  PROCTORS_MASTER.forEach((p, idx) => {
    const mod = idx % 10;
    const empStatus: TeacherEmploymentStatus =
      mod < 6 ? 'PNS' : mod < 9 ? 'PPPK' : 'GTT / Honorer';
    const gender = inferTeacherGender(p.nama);
    const mapel = inferSubject(p.nama, idx);
    const golongan =
      empStatus === 'PNS'
        ? PNS_GRADES[idx % PNS_GRADES.length]
        : empStatus === 'PPPK'
          ? 'IX'
          : '-';
    const role: TeacherRole =
      idx === 5 || idx === 12
        ? 'Wali Kelas'
        : idx === 18
          ? 'Guru Pembina'
          : idx === 27
            ? 'Guru BK'
            : 'Guru Mata Pelajaran';

    const classTierList = ['X 1', 'X 2', 'XI 1', 'XI 3', 'XII 2', 'XII 5'];
    const tugasTambahan =
      role === 'Wali Kelas'
        ? `Wali Kelas ${classTierList[idx % classTierList.length]} & Pengawas Kode ${String(p.code).padStart(2, '0')}`
        : `Pengawas Ujian (Kode ${String(p.code).padStart(2, '0')})`;

    pushTeacher({
      nama: p.nama,
      nip: p.nip?.trim() || generateSyntheticNip(idx + 5, empStatus),
      nuptk: generateNuptk(idx + 12),
      jenisKelamin: gender,
      jabatan: role,
      mataPelajaran: role === 'Guru BK' ? 'Bimbingan Konseling (BK)' : mapel,
      tugasTambahan,
      statusKepegawaian: empStatus,
      golongan,
      pendidikan: inferPendidikan(p.nama),
      status: p.status === 'Aktif' ? 'Aktif' : 'Nonaktif',
      avatarVariant: p.avatarVariant,
    });
  });

  return records;
}

export const TEACHERS_MASTER: TeacherRecord[] = buildInitialTeachersMaster();

export function loadTeachers(): TeacherRecord[] {
  try {
    const saved = localStorage.getItem(TEACHERS_STORAGE_KEY);
    if (saved !== null) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed)) {
        return parsed as TeacherRecord[];
      }
    }
  } catch {
    // ignore storage failure
  }
  return TEACHERS_MASTER;
}

export function saveTeachers(next: TeacherRecord[]): void {
  try {
    localStorage.setItem(TEACHERS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
}

export function resetTeachersToDefault(): TeacherRecord[] {
  try {
    localStorage.removeItem(TEACHERS_STORAGE_KEY);
  } catch {
    // ignore
  }
  return TEACHERS_MASTER;
}

export function exportTeachersExcelCsv(teachers: TeacherRecord[]): void {
  const header =
    'No,Nama Guru,NIP,NUPTK,Jenis Kelamin,Jabatan,Mata Pelajaran,Tugas Tambahan,Status Kepegawaian,Golongan,Pendidikan,Status';
  const rows = teachers.map((t, idx) =>
    [
      String(idx + 1),
      t.nama,
      t.nip,
      t.nuptk,
      t.jenisKelamin,
      t.jabatan,
      t.mataPelajaran,
      t.tugasTambahan,
      t.statusKepegawaian,
      t.golongan,
      t.pendidikan,
      t.status,
    ]
      .map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`)
      .join(','),
  );
  const bom = '\uFEFF';
  const blob = new Blob([bom + [header, ...rows].join('\n')], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Data_Guru_SMAN1ALALAK_${teachers.length}Guru.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function downloadTeachersCsvTemplate(): void {
  const header =
    'Nama Guru,NIP,NUPTK,Jenis Kelamin,Jabatan,Mata Pelajaran,Tugas Tambahan,Status Kepegawaian,Golongan,Pendidikan,Status';
  const sample = [
    '"H. Ahmad Fauzi, S.Pd, M.Pd","198104122008011009","7744759660200012","L","Guru Mata Pelajaran","Matematika","Wali Kelas XI 2","PNS","III/d","S2","Aktif"',
    '"Nadia Kusuma, S.Pd","-","1852770671130042","P","Guru BK","Bimbingan Konseling (BK)","Koordinator BK","GTT / Honorer","-","S1","Aktif"',
  ];
  const blob = new Blob(['\uFEFF' + [header, ...sample].join('\n')], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'Template_Import_Data_Guru_SMAN1ALALAK.csv';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

function parseCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if ((ch === ',' || ch === ';') && !inQuotes) {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

export function parseTeachersCsv(csvText: string, startNoUrut = 1): TeacherRecord[] {
  const clean = csvText.replace(/^\uFEFF/, '');
  const lines = clean
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return [];

  const firstCells = parseCsvLine(lines[0]).map((c) => c.toLowerCase());
  const hasHeader =
    firstCells.some((c) => c.includes('nama')) || firstCells.some((c) => c.includes('nip'));
  const dataLines = hasHeader ? lines.slice(1) : lines;

  // Determine column index offsets if header includes "No"
  const offset =
    hasHeader && (firstCells[0] === 'no' || firstCells[0] === 'no.') ? 1 : 0;

  const imported: TeacherRecord[] = [];
  dataLines.forEach((line, idx) => {
    const cols = parseCsvLine(line);
    const nama = (cols[offset] ?? '').trim();
    if (!nama) return;
    const nip = (cols[offset + 1] ?? '-').trim() || '-';
    const nuptk = (cols[offset + 2] ?? '-').trim() || '-';
    const jkRaw = (cols[offset + 3] ?? '').trim().toUpperCase();
    const jenisKelamin: TeacherGender =
      jkRaw === 'P' || jkRaw === 'PEREMPUAN' ? 'P' : jkRaw === 'L' || jkRaw === 'LAKI-LAKI' ? 'L' : inferTeacherGender(nama);
    const rawJabatan = (cols[offset + 4] ?? '').trim();
    const jabatan: TeacherRole = (TEACHER_ROLES.find(
      (r) => r.toLowerCase() === rawJabatan.toLowerCase(),
    ) ?? 'Guru Mata Pelajaran') as TeacherRole;
    const mataPelajaran = (cols[offset + 5] ?? '').trim() || 'Mata Pelajaran Umum';
    const tugasTambahan = (cols[offset + 6] ?? '').trim() || '-';
    const rawEmp = (cols[offset + 7] ?? '').trim();
    const statusKepegawaian: TeacherEmploymentStatus = (TEACHER_EMPLOYMENT_OPTIONS.find(
      (s) => s.toLowerCase() === rawEmp.toLowerCase(),
    ) ?? 'PNS') as TeacherEmploymentStatus;
    const golongan = (cols[offset + 8] ?? '').trim() || (statusKepegawaian === 'GTT / Honorer' ? '-' : 'III/c');
    const pendidikan = (cols[offset + 9] ?? '').trim() || inferPendidikan(nama);
    const rawActive = (cols[offset + 10] ?? '').trim();
    const status: TeacherActiveStatus = (TEACHER_STATUS_OPTIONS.find(
      (s) => s.toLowerCase() === rawActive.toLowerCase(),
    ) ?? 'Aktif') as TeacherActiveStatus;

    const seq = startNoUrut + imported.length;
    imported.push({
      id: `guru-${Date.now()}-${idx}`,
      noUrut: seq,
      nama,
      nip,
      nuptk,
      jenisKelamin,
      jabatan,
      mataPelajaran,
      tugasTambahan,
      statusKepegawaian,
      golongan,
      pendidikan,
      status,
      avatarVariant:
        jenisKelamin === 'P'
          ? seq % 2 === 0
            ? 'sekretaris'
            : 'proktor'
          : seq % 2 === 0
            ? 'ketua'
            : 'bendahara',
    });
  });

  return imported;
}
