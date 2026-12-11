import React from 'react';
import { LOGO_LEFT_DATA_URI, LOGO_RIGHT_DATA_URI } from '../data/pasData';
import type { ActivityReportData } from '../utils/activityReportBuilder';

export type ActivityReportPrintScope = 'all' | 'rooms' | 'subjects' | 'proctors';

export interface ActivityReportPrintBlockProps {
  report: ActivityReportData;
  scope?: ActivityReportPrintScope;
  schoolName?: string;
  schoolAddress?: string;
  semester?: 'Ganjil' | 'Genap';
  academicYear?: string;
  principalName?: string;
  principalNip?: string;
  chairName?: string;
  chairNip?: string;
  cityLabel?: string;
}

export const ActivityReportPrintBlock: React.FC<ActivityReportPrintBlockProps> = ({
  report,
  scope = 'all',
  schoolName = 'SMA NEGERI 1 ALALAK',
  schoolAddress = 'Jalan Brigjen. H. Hasan Basri KM. 11 Handil Bakti Kec. Alalak Kab. Batola, 70582',
  semester = 'Ganjil',
  academicYear = '2026/2027',
  principalName = 'Hj. Rusidah, S.Pd, M.Pd',
  principalNip = '196904151994122003',
  chairName = 'Drs. H. Ahmad, M.Pd',
  chairNip = '196805121993031005',
  cityLabel = 'Alalak',
}) => {
  const { summary, roomRows, subjectRows, proctorRows } = report;
  const includeRooms = scope === 'all' || scope === 'rooms';
  const includeSubjects = scope === 'all' || scope === 'subjects';
  const includeProctors = scope === 'all' || scope === 'proctors';

  const printedDate = new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date());

  const chunkedProctors: (typeof proctorRows)[] = [];
  const PROCTOR_ROWS_PER_PAGE = 26;
  for (let i = 0; i < proctorRows.length; i += PROCTOR_ROWS_PER_PAGE) {
    chunkedProctors.push(proctorRows.slice(i, i + PROCTOR_ROWS_PER_PAGE));
  }
  if (chunkedProctors.length === 0) chunkedProctors.push([]);

  return (
    <>
      {/* PAGE 1: Header + Executive Summary + Peserta per Ruang + Mapel Diujikan */}
      {(includeRooms || includeSubjects) && (
        <div
          className="print-sheet-page bg-white text-[#0F172A] px-[12mm] py-[10mm]"
          style={{ width: '210mm', minHeight: '297mm', boxSizing: 'border-box' }}
        >
          {/* Official School Kop Surat */}
          <div className="flex items-center justify-between gap-3 border-b-[2.5px] border-[#0F295C] pb-2 mb-3">
            <div className="w-[16mm] flex items-center justify-center shrink-0">
              <img
                src={LOGO_LEFT_DATA_URI}
                alt="Logo Pemerintah Provinsi"
                className="h-[14mm] w-auto object-contain"
              />
            </div>
            <div className="text-center flex-1 min-w-0">
              <div className="text-[11px] font-bold uppercase tracking-wide text-[#0F172A]">
                PEMERINTAH PROVINSI KALIMANTAN SELATAN · DINAS PENDIDIKAN DAN KEBUDAYAAN
              </div>
              <div className="text-[13.5px] font-extrabold uppercase tracking-wide text-[#0F295C]">
                {schoolName}
              </div>
              <div className="text-[8.5px] text-[#334155] leading-tight mt-0.5">
                {schoolAddress}
              </div>
            </div>
            <div className="w-[16mm] flex items-center justify-center shrink-0">
              <img
                src={LOGO_RIGHT_DATA_URI}
                alt={`Logo ${schoolName}`}
                className="h-[13.5mm] w-auto object-contain"
              />
            </div>
          </div>

          <div className="text-center mb-3">
            <div className="text-[11.5px] font-extrabold uppercase text-[#0F172A] tracking-wide">
              LAPORAN PELAKSANAAN PENILAIAN AKHIR SEMESTER (PAS) {semester.toUpperCase()}
            </div>
            <div className="text-[9.5px] font-semibold text-[#1E3A8A]">
              Tahun Pelajaran {academicYear} · Rekapitulasi Peserta, Ruang, Mata Pelajaran, dan Pengawas
            </div>
          </div>

          {/* Executive Summary Grid */}
          <div className="grid grid-cols-4 gap-2 mb-3 text-[8.5px]">
            <div className="border border-[#CBD5E1] rounded p-2 bg-[#F8FAFC]">
              <div className="text-[#475569] font-semibold">Total Peserta</div>
              <div className="text-[13px] font-extrabold text-[#0F295C] tabular-nums">
                {summary.totalStudents} Siswa
              </div>
              <div className="text-[7.5px] text-[#475569] tabular-nums">
                X: {summary.tierCounts.X} · XI: {summary.tierCounts.XI} · XII: {summary.tierCounts.XII}
              </div>
            </div>
            <div className="border border-[#CBD5E1] rounded p-2 bg-[#F8FAFC]">
              <div className="text-[#475569] font-semibold">Ruang &amp; Kelas Ujian</div>
              <div className="text-[13px] font-extrabold text-[#0F295C] tabular-nums">
                {summary.totalRooms} Ruang
              </div>
              <div className="text-[7.5px] text-[#475569] tabular-nums">
                {summary.totalClasses} Kelas · {summary.totalDesks} Meja
              </div>
            </div>
            <div className="border border-[#CBD5E1] rounded p-2 bg-[#F8FAFC]">
              <div className="text-[#475569] font-semibold">Mapel &amp; Sesi Ujian</div>
              <div className="text-[13px] font-extrabold text-[#0F295C] tabular-nums">
                {summary.uniqueSubjectsCount} Mapel
              </div>
              <div className="text-[7.5px] text-[#475569] tabular-nums">
                {summary.activeScheduleEntries} Jadwal · {summary.examDaysCount} Hari
              </div>
            </div>
            <div className="border border-[#CBD5E1] rounded p-2 bg-[#F8FAFC]">
              <div className="text-[#475569] font-semibold">Pengawasan &amp; Hadir</div>
              <div className="text-[13px] font-extrabold text-[#0F295C] tabular-nums">
                {summary.totalProctors} Pengawas
              </div>
              <div className="text-[7.5px] text-[#475569] tabular-nums">
                {summary.totalProctorShifts} Sesi Tugas · Hadir {summary.attendanceRatePct}%
              </div>
            </div>
          </div>

          {/* Section 1: Peserta per Ruangan */}
          {includeRooms && (
            <div className="mb-3.5">
              <div className="text-[9.5px] font-extrabold text-[#0F295C] uppercase mb-1">
                A. Rekapitulasi Jumlah Peserta Mengikuti Ruangan
              </div>
              <table className="w-full border-collapse text-[8px] tabular-nums">
                <thead>
                  <tr className="bg-[#E2ECFA] text-[#0F295C] font-bold">
                    <th className="border border-[#475569] py-1 px-1.5 text-center w-8">No</th>
                    <th className="border border-[#475569] py-1 px-1.5 text-left">Ruangan</th>
                    <th className="border border-[#475569] py-1 px-1.5 text-right">Peserta</th>
                    <th className="border border-[#475569] py-1 px-1.5 text-right">Meja</th>
                    <th className="border border-[#475569] py-1 px-1.5 text-right">X</th>
                    <th className="border border-[#475569] py-1 px-1.5 text-right">XI</th>
                    <th className="border border-[#475569] py-1 px-1.5 text-right">XII</th>
                    <th className="border border-[#475569] py-1 px-1.5 text-left">Kelas Peserta</th>
                    <th className="border border-[#475569] py-1 px-1.5 text-center">No. Peserta</th>
                    <th className="border border-[#475569] py-1 px-1.5 text-right">Sesi Ujian</th>
                  </tr>
                </thead>
                <tbody>
                  {roomRows.map((r, idx) => (
                    <tr key={r.roomLabel} className={idx % 2 === 1 ? 'bg-[#F8FAFC]' : 'bg-white'}>
                      <td className="border border-[#94A3B8] py-0.5 px-1.5 text-center">{idx + 1}</td>
                      <td className="border border-[#94A3B8] py-0.5 px-1.5 font-bold">{r.roomLabel}</td>
                      <td className="border border-[#94A3B8] py-0.5 px-1.5 text-right font-bold">
                        {r.studentCount}
                      </td>
                      <td className="border border-[#94A3B8] py-0.5 px-1.5 text-right">{r.deskCount}</td>
                      <td className="border border-[#94A3B8] py-0.5 px-1.5 text-right">{r.tierCounts.X}</td>
                      <td className="border border-[#94A3B8] py-0.5 px-1.5 text-right">{r.tierCounts.XI}</td>
                      <td className="border border-[#94A3B8] py-0.5 px-1.5 text-right">{r.tierCounts.XII}</td>
                      <td className="border border-[#94A3B8] py-0.5 px-1.5">{r.classesLabel}</td>
                      <td className="border border-[#94A3B8] py-0.5 px-1.5 text-center font-mono">
                        {r.noRangeLabel}
                      </td>
                      <td className="border border-[#94A3B8] py-0.5 px-1.5 text-right">
                        {r.examSessionCount}
                      </td>
                    </tr>
                  ))}
                  <tr className="bg-[#EEF4FC] font-bold text-[#0F295C]">
                    <td colSpan={2} className="border border-[#475569] py-1 px-1.5 text-right">
                      TOTAL
                    </td>
                    <td className="border border-[#475569] py-1 px-1.5 text-right">
                      {summary.totalStudents}
                    </td>
                    <td className="border border-[#475569] py-1 px-1.5 text-right">
                      {summary.totalDesks}
                    </td>
                    <td className="border border-[#475569] py-1 px-1.5 text-right">
                      {summary.tierCounts.X}
                    </td>
                    <td className="border border-[#475569] py-1 px-1.5 text-right">
                      {summary.tierCounts.XI}
                    </td>
                    <td className="border border-[#475569] py-1 px-1.5 text-right">
                      {summary.tierCounts.XII}
                    </td>
                    <td colSpan={2} className="border border-[#475569] py-1 px-1.5">
                      {summary.totalClasses} Rombel Kelas
                    </td>
                    <td className="border border-[#475569] py-1 px-1.5 text-right">
                      {summary.totalBeritaAcara}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}

          {/* Section 2: Mata Pelajaran yang Diujikan */}
          {includeSubjects && (
            <div className="mb-3">
              <div className="text-[9.5px] font-extrabold text-[#0F295C] uppercase mb-1">
                B. Rekapitulasi Mata Pelajaran yang Diujikan ({subjectRows.length} Mata Pelajaran)
              </div>
              <table className="w-full border-collapse text-[8px] tabular-nums">
                <thead>
                  <tr className="bg-[#E2ECFA] text-[#0F295C] font-bold">
                    <th className="border border-[#475569] py-1 px-1.5 text-center w-8">No</th>
                    <th className="border border-[#475569] py-1 px-1.5 text-left">Mata Pelajaran</th>
                    <th className="border border-[#475569] py-1 px-1.5 text-center">Jenjang</th>
                    <th className="border border-[#475569] py-1 px-1.5 text-left">Kelas Peserta</th>
                    <th className="border border-[#475569] py-1 px-1.5 text-right">Sesi</th>
                    <th className="border border-[#475569] py-1 px-1.5 text-right">Peserta</th>
                    <th className="border border-[#475569] py-1 px-1.5 text-left">Tanggal Ujian</th>
                  </tr>
                </thead>
                <tbody>
                  {subjectRows.map((s, idx) => (
                    <tr key={s.subject} className={idx % 2 === 1 ? 'bg-[#F8FAFC]' : 'bg-white'}>
                      <td className="border border-[#94A3B8] py-0.5 px-1.5 text-center">{idx + 1}</td>
                      <td className="border border-[#94A3B8] py-0.5 px-1.5 font-semibold">{s.subject}</td>
                      <td className="border border-[#94A3B8] py-0.5 px-1.5 text-center">
                        {s.tiers.join(', ') || '-'}
                      </td>
                      <td className="border border-[#94A3B8] py-0.5 px-1.5">{s.classesLabel}</td>
                      <td className="border border-[#94A3B8] py-0.5 px-1.5 text-right font-bold">
                        {s.sessionCount}
                      </td>
                      <td className="border border-[#94A3B8] py-0.5 px-1.5 text-right">
                        {s.participantCount}
                      </td>
                      <td className="border border-[#94A3B8] py-0.5 px-1.5">{s.dateRangeLabel}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {!includeProctors && (
            <div className="mt-6 grid grid-cols-2 gap-8 text-[9px] text-[#0F172A]">
              <div className="text-center">
                <div>Mengetahui,</div>
                <div className="font-bold">Kepala Sekolah</div>
                <div className="h-14" />
                <div className="font-bold underline">{principalName}</div>
                <div className="font-mono text-[8px]">NIP. {principalNip}</div>
              </div>
              <div className="text-center">
                <div>
                  {cityLabel}, {printedDate}
                </div>
                <div className="font-bold">Ketua Panitia Pelaksana PAS</div>
                <div className="h-14" />
                <div className="font-bold underline">{chairName}</div>
                <div className="font-mono text-[8px]">NIP. {chairNip}</div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* PAGE 2+: Rekap Beban Mengawas Pengawas per Ruangan */}
      {includeProctors &&
        chunkedProctors.map((pageRows, pageIdx) => {
          const isLastPage = pageIdx === chunkedProctors.length - 1;
          return (
            <div
              key={pageIdx}
              className="print-sheet-page bg-white text-[#0F172A] px-[12mm] py-[10mm] flex flex-col justify-between"
              style={{ width: '210mm', minHeight: '297mm', boxSizing: 'border-box' }}
            >
              <div>
                <div className="flex items-center justify-between border-b-2 border-[#0F295C] pb-1.5 mb-2.5">
                  <div>
                    <div className="text-[10.5px] font-extrabold uppercase text-[#0F295C]">
                      C. REKAPITULASI BEBAN MENGAWAS PENGAWAS RUANGAN ({proctorRows.length} PENGAWAS)
                    </div>
                    <div className="text-[8.5px] text-[#475569]">
                      {schoolName} · PAS Semester {semester} Tahun Pelajaran {academicYear}
                    </div>
                  </div>
                  <div className="text-[8.5px] font-mono font-semibold text-[#334155]">
                    Hal. {pageIdx + 1} / {chunkedProctors.length}
                  </div>
                </div>

                <table className="w-full border-collapse text-[8px] tabular-nums">
                  <thead>
                    <tr className="bg-[#E2ECFA] text-[#0F295C] font-bold">
                      <th className="border border-[#475569] py-1 px-1.5 text-center w-10">Kode</th>
                      <th className="border border-[#475569] py-1 px-1.5 text-left">Nama Pengawas &amp; NIP</th>
                      <th className="border border-[#475569] py-1 px-1.5 text-left">Mapel Guru</th>
                      <th className="border border-[#475569] py-1 px-1.5 text-right w-14">Mengawas</th>
                      <th className="border border-[#475569] py-1 px-1.5 text-right w-12">Ruang</th>
                      <th className="border border-[#475569] py-1 px-1.5 text-left">
                        Rincian Ruang &amp; Frekuensi
                      </th>
                      <th className="border border-[#475569] py-1 px-1.5 text-center w-14">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pageRows.map((p, idx) => (
                      <tr key={p.proctorId} className={idx % 2 === 1 ? 'bg-[#F8FAFC]' : 'bg-white'}>
                        <td className="border border-[#94A3B8] py-0.5 px-1.5 text-center font-mono font-bold text-[#1D4ED8]">
                          {String(p.code).padStart(2, '0')}
                        </td>
                        <td className="border border-[#94A3B8] py-0.5 px-1.5">
                          <div className="font-bold text-[#0F172A]">{p.nama}</div>
                          <div className="font-mono text-[7px] text-[#475569]">{p.nip}</div>
                        </td>
                        <td className="border border-[#94A3B8] py-0.5 px-1.5">{p.mataPelajaranGuru}</td>
                        <td className="border border-[#94A3B8] py-0.5 px-1.5 text-right font-bold">
                          {p.totalShifts}x
                        </td>
                        <td className="border border-[#94A3B8] py-0.5 px-1.5 text-right">
                          {p.activeRoomCount}
                        </td>
                        <td className="border border-[#94A3B8] py-0.5 px-1.5 font-mono text-[7.5px]">
                          {p.roomsSummary}
                        </td>
                        <td className="border border-[#94A3B8] py-0.5 px-1.5 text-center">
                          {p.status}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {isLastPage && (
                <div className="mt-6 grid grid-cols-2 gap-8 text-[9px] text-[#0F172A]">
                  <div className="text-center">
                    <div>Mengetahui,</div>
                    <div className="font-bold">Kepala Sekolah</div>
                    <div className="h-14" />
                    <div className="font-bold underline">{principalName}</div>
                    <div className="font-mono text-[8px]">NIP. {principalNip}</div>
                  </div>
                  <div className="text-center">
                    <div>
                      {cityLabel}, {printedDate}
                    </div>
                    <div className="font-bold">Ketua Panitia Pelaksana PAS</div>
                    <div className="h-14" />
                    <div className="font-bold underline">{chairName}</div>
                    <div className="font-mono text-[8px]">NIP. {chairNip}</div>
                  </div>
                </div>
              )}
            </div>
          );
        })}
    </>
  );
};
