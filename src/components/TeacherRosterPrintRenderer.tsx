import React from 'react';
import { LOGO_LEFT_DATA_URI, LOGO_RIGHT_DATA_URI } from '../data/pasData';
import type { TeacherRecord } from '../data/teacherData';

interface TeacherRosterPrintBlockProps {
  teachers: TeacherRecord[];
  schoolName?: string;
  schoolAddress?: string;
  academicYear?: string;
  principalName?: string;
  principalNip?: string;
}

export const TeacherRosterPrintBlock: React.FC<TeacherRosterPrintBlockProps> = ({
  teachers,
  schoolName = 'SMA NEGERI 1 ALALAK',
  schoolAddress = 'Jalan Brigjen. H. Hasan Basri KM. 11 Handil Bakti Kec. Alalak Kab. Batola ,70582',
  academicYear = '2026/2027',
  principalName = 'Hj. Rusidah, S.Pd, M.Pd',
  principalNip = '196904151994122003',
}) => {
  const sorted = [...teachers].sort((a, b) => a.noUrut - b.noUrut || a.nama.localeCompare(b.nama, 'id'));
  const rowsPerPage = 26;
  const pages: TeacherRecord[][] = [];
  for (let i = 0; i < sorted.length; i += rowsPerPage) {
    pages.push(sorted.slice(i, i + rowsPerPage));
  }
  if (pages.length === 0) pages.push([]);

  return (
    <>
      {pages.map((pageRows, pageIdx) => {
        const isLastPage = pageIdx === pages.length - 1;
        return (
          <div
            key={pageIdx}
            className="print-sheet-page bg-white text-[#0F172A] px-[12mm] py-[10mm] flex flex-col justify-between"
            style={{ width: '210mm', minHeight: '297mm', boxSizing: 'border-box' }}
          >
            <div>
              {/* Official Kop Surat */}
              <div className="flex items-center justify-between gap-3 border-b-2 border-[#0F295C] pb-2 mb-3">
                <div className="w-[15mm] flex items-center justify-center shrink-0">
                  <img
                    src={LOGO_LEFT_DATA_URI}
                    alt="Logo Pemerintah Provinsi Kalimantan Selatan"
                    className="h-[13.5mm] w-auto max-w-full object-contain"
                  />
                </div>
                <div className="text-center flex-1 min-w-0">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#1E3A8A]">
                    PEMERINTAH PROVINSI KALIMANTAN SELATAN · DINAS PENDIDIKAN DAN KEBUDAYAAN
                  </div>
                  <div className="text-[13.5px] font-extrabold uppercase tracking-wide text-[#0F172A] leading-snug">
                    {schoolName}
                  </div>
                  <div className="text-[8.5px] text-[#475569] mt-0.5 truncate">
                    {schoolAddress}
                  </div>
                </div>
                <div className="w-[15mm] flex items-center justify-center shrink-0">
                  <img
                    src={LOGO_RIGHT_DATA_URI}
                    alt={`Logo ${schoolName}`}
                    className="h-[13mm] w-auto max-w-full object-contain"
                  />
                </div>
              </div>

              <div className="flex items-end justify-between gap-3 mb-2.5">
                <div>
                  <h1 className="text-[13px] font-extrabold uppercase text-[#0F172A]">
                    DAFTAR GURU DAN TENAGA PENDIDIK SEKOLAH
                  </h1>
                  <div className="text-[10px] font-semibold text-[#1D4ED8]">
                    TAHUN PELAJARAN {academicYear} · TOTAL {sorted.length} PENDIDIK
                  </div>
                </div>
                <div className="text-[9.5px] font-mono text-[#475569]">
                  Halaman {pageIdx + 1} / {pages.length}
                </div>
              </div>

              <table className="w-full border-collapse text-[8.8px] leading-snug">
                <thead>
                  <tr className="bg-[#DCE8FB] text-[#0F295C] font-bold">
                    <th className="border border-[#94A3B8] py-1.5 px-1 text-center w-7">No</th>
                    <th className="border border-[#94A3B8] py-1.5 px-2 text-left">Nama Lengkap &amp; Gelar</th>
                    <th className="border border-[#94A3B8] py-1.5 px-1.5 text-left w-28">NIP / NUPTK</th>
                    <th className="border border-[#94A3B8] py-1.5 px-1 text-center w-8">L/P</th>
                    <th className="border border-[#94A3B8] py-1.5 px-1.5 text-left w-28">Jabatan</th>
                    <th className="border border-[#94A3B8] py-1.5 px-1.5 text-left">Mata Pelajaran</th>
                    <th className="border border-[#94A3B8] py-1.5 px-1 text-center w-20">Kepegawaian</th>
                    <th className="border border-[#94A3B8] py-1.5 px-1 text-center w-10">Gol</th>
                    <th className="border border-[#94A3B8] py-1.5 px-1 text-center w-14">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {pageRows.map((t, idx) => (
                    <tr key={t.id} className={idx % 2 === 1 ? 'bg-[#F8FAFC]' : 'bg-white'}>
                      <td className="border border-[#CBD5E1] py-1 px-1 text-center font-mono">
                        {pageIdx * rowsPerPage + idx + 1}
                      </td>
                      <td className="border border-[#CBD5E1] py-1 px-2 font-semibold text-[#0F172A]">
                        {t.nama}
                      </td>
                      <td className="border border-[#CBD5E1] py-1 px-1.5 font-mono text-[8.2px]">
                        <div>{t.nip !== '-' ? t.nip : '-'}</div>
                        <div className="text-[#64748B] text-[7.5px]">NUPTK: {t.nuptk}</div>
                      </td>
                      <td className="border border-[#CBD5E1] py-1 px-1 text-center font-semibold">
                        {t.jenisKelamin}
                      </td>
                      <td className="border border-[#CBD5E1] py-1 px-1.5">{t.jabatan}</td>
                      <td className="border border-[#CBD5E1] py-1 px-1.5">{t.mataPelajaran}</td>
                      <td className="border border-[#CBD5E1] py-1 px-1 text-center font-medium">
                        {t.statusKepegawaian}
                      </td>
                      <td className="border border-[#CBD5E1] py-1 px-1 text-center font-mono">
                        {t.golongan}
                      </td>
                      <td className="border border-[#CBD5E1] py-1 px-1 text-center">
                        {t.status}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {isLastPage && (
              <div className="mt-5 flex justify-end">
                <div className="w-[70mm] text-[9.5px] leading-snug text-[#0F172A]">
                  <div>Alalak, Penilaian Akhir Semester {academicYear}</div>
                  <div className="font-semibold">Kepala {schoolName},</div>
                  <div className="h-[15mm]" />
                  <div className="font-bold underline">{principalName}</div>
                  <div className="font-mono text-[8.8px]">NIP. {principalNip}</div>
                </div>
              </div>
            )}
          </div>
        );
      })}
    </>
  );
};
