import type {
  BPReading,
  Medication,
  MedicationChange,
  MedicationDoseLog,
  PatientProfile,
} from '../types/health';
import {
  calcMAP,
  calcPulsePressure,
  classifyBP,
  computeAdherenceStats,
  computeClinicalSummary,
  computeMedChangeImpact,
  formatChangeTypeLabel,
  formatCuffSizeLabel,
  formatDisplayDate,
  formatGenderLabel,
  formatMonitorTypeLabel,
  formatTime12h,
} from './clinical';

function sanitizeCsvCell(value: string | number): string {
  let str = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function downloadDoctorCsv(
  profile: PatientProfile,
  readings: BPReading[],
  startDate: string,
  endDate: string
): void {
  const headers = [
    'Date',
    'Time',
    'Period',
    'Systolic (mmHg)',
    'Diastolic (mmHg)',
    'Heart Rate (BPM)',
    'Pulse Pressure (mmHg)',
    'MAP (mmHg)',
    'AHA Category',
    'Arm',
    'Posture',
    'After Medication',
    'Symptoms',
    'Notes',
  ];

  const rows = readings.map((r) => {
    const cat = classifyBP(r.systolic, r.diastolic);
    return [
      r.timestamp.slice(0, 10),
      formatTime12h(r.timestamp),
      r.period,
      r.systolic,
      r.diastolic,
      r.pulse,
      calcPulsePressure(r.systolic, r.diastolic),
      calcMAP(r.systolic, r.diastolic),
      cat.label,
      r.arm,
      r.posture,
      r.afterMedication ? 'Yes' : 'Before Dose',
      r.symptoms.filter((s) => s !== 'None').join('; ') || 'None',
      r.notes,
    ]
      .map(sanitizeCsvCell)
      .join(',');
  });

  const csvContent = [headers.map(sanitizeCsvCell).join(','), ...rows].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const safeName = profile.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'patient';
  a.href = url;
  a.download = `clearheart-bp-log-${safeName}-${startDate}-to-${endDate}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export async function downloadDoctorPdf(params: {
  profile: PatientProfile;
  readings: BPReading[];
  allReadings: BPReading[];
  medications: Medication[];
  medicationChanges: MedicationChange[];
  doseLogs: MedicationDoseLog[];
  startDate: string;
  endDate: string;
}): Promise<void> {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ]);
  const {
    profile,
    readings,
    allReadings,
    medications,
    medicationChanges,
    doseLogs,
    startDate,
    endDate,
  } = params;

  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'letter' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 42;
  const summary = computeClinicalSummary(
    readings,
    profile.targetSystolic,
    profile.targetDiastolic
  );
  const avgCategory =
    summary.count > 0 ? classifyBP(summary.avgSystolic, summary.avgDiastolic) : null;
  const adherence = computeAdherenceStats(medications, doseLogs, 14);

  // Header band
  doc.setFillColor(15, 92, 110);
  doc.rect(0, 0, pageWidth, 68, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.text('ClearHeart · Blood Pressure & Medication Clinical Summary', margin, 32);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(
    `Reporting Period: ${formatDisplayDate(startDate)} — ${formatDisplayDate(endDate)}   |   Generated: ${formatDisplayDate(new Date().toISOString())}`,
    margin,
    51
  );

  // Patient & Physician Info
  let y = 92;
  doc.setTextColor(17, 28, 34);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('Patient & Care Information', margin, y);

  y += 14;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(51, 65, 85);
  const genderText = formatGenderLabel(profile.gender);
  doc.text(`Patient: ${profile.name}${genderText ? ` (${genderText})` : ''}`, margin, y);
  doc.text(
    `DOB: ${profile.dateOfBirth ? formatDisplayDate(profile.dateOfBirth) : 'Not specified'}`,
    margin + 250,
    y
  );
  y += 14;
  doc.text(`Physician: ${profile.doctorName || 'Not specified'}`, margin, y);
  doc.text(`Clinic: ${profile.clinicName || 'Not specified'}`, margin + 250, y);
  y += 14;
  doc.text(
    `Target Blood Pressure: < ${profile.targetSystolic}/${profile.targetDiastolic} mmHg`,
    margin,
    y
  );
  if (profile.doctorPhone) {
    doc.text(`Phone: ${profile.doctorPhone}`, margin + 250, y);
  }
  y += 14;
  const monitorDetails = [
    formatMonitorTypeLabel(profile.monitorType),
    profile.monitorModel ? `(${profile.monitorModel})` : '',
  ]
    .filter(Boolean)
    .join(' ');
  const cuffDetails =
    profile.cuffSize && profile.cuffSize !== 'na'
      ? `Cuff: ${formatCuffSizeLabel(profile.cuffSize)}`
      : '';
  const calibratedDetails = profile.monitorCalibratedDate
    ? `Checked: ${formatDisplayDate(profile.monitorCalibratedDate)}`
    : '';
  doc.text(
    `BP Monitor: ${[monitorDetails, cuffDetails, calibratedDetails].filter(Boolean).join(' · ')}`,
    margin,
    y
  );

  // Clinical Metrics Summary Box
  y += 22;
  doc.setTextColor(17, 28, 34);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('Summary Metrics', margin, y);

  autoTable(doc, {
    startY: y + 8,
    margin: { left: margin, right: margin },
    theme: 'grid',
    headStyles: { fillColor: [241, 245, 249], textColor: [17, 28, 34], fontStyle: 'bold', fontSize: 8.5 },
    bodyStyles: { fontSize: 9, textColor: [30, 41, 59] },
    head: [
      [
        'Overall Average BP',
        'Morning Avg',
        'Evening Avg',
        'Avg Heart Rate',
        'Pulse Press. / MAP',
        'In-Target / Adherence',
      ],
    ],
    body: [
      [
        summary.count > 0
          ? `${summary.avgSystolic}/${summary.avgDiastolic} mmHg\n(${avgCategory?.shortLabel ?? ''}, n=${summary.count})`
          : 'No readings',
        summary.morningAvg
          ? `${summary.morningAvg.systolic}/${summary.morningAvg.diastolic} mmHg\n(n=${summary.morningAvg.count})`
          : '—',
        summary.eveningAvg
          ? `${summary.eveningAvg.systolic}/${summary.eveningAvg.diastolic} mmHg\n(n=${summary.eveningAvg.count})`
          : '—',
        summary.count > 0
          ? `${summary.avgPulse} BPM\n(${summary.minPulse}–${summary.maxPulse})`
          : '—',
        summary.count > 0
          ? `PP: ${summary.avgPulsePressure} mmHg\nMAP: ${summary.avgMAP} mmHg`
          : '—',
        `${summary.inTargetPct}% in target\n${adherence.percentage}% med adherence (14d)`,
      ],
    ],
  });

  let nextY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y + 60;

  // Active Medications
  nextY += 22;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(17, 28, 34);
  doc.text('Active Heart & Blood Pressure Medications', margin, nextY);

  const activeMeds = medications.filter((m) => m.status === 'active');
  autoTable(doc, {
    startY: nextY + 8,
    margin: { left: margin, right: margin },
    theme: 'striped',
    headStyles: { fillColor: [15, 92, 110], textColor: [255, 255, 255], fontSize: 8.5 },
    bodyStyles: { fontSize: 8.5, textColor: [30, 41, 59] },
    head: [['Medication', 'Dosage', 'Daily Schedule', 'Prescriber', 'Instructions']],
    body:
      activeMeds.length > 0
        ? activeMeds.map((m) => [
            m.name,
            m.dosage,
            m.scheduleTimes.map(formatTime12h).join(', '),
            m.prescriber || '—',
            m.instructions || m.purpose || '—',
          ])
        : [['No active medications listed', '', '', '', '']],
  });

  nextY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? nextY + 50;

  // Medication Changes & Before/After Impact
  if (medicationChanges.length > 0) {
    nextY += 22;
    if (nextY > 680) {
      doc.addPage();
      nextY = 48;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(17, 28, 34);
    doc.text('Recorded Medication & Dosage Changes (14-Day Pre/Post Impact)', margin, nextY);

    autoTable(doc, {
      startY: nextY + 8,
      margin: { left: margin, right: margin },
      theme: 'striped',
      headStyles: { fillColor: [51, 65, 85], textColor: [255, 255, 255], fontSize: 8.5 },
      bodyStyles: { fontSize: 8, textColor: [30, 41, 59] },
      head: [['Date', 'Medication', 'Change', 'Dosage', 'Pre → Post BP (14d)', 'Clinical Reason']],
      body: medicationChanges.map((chg) => {
        const impact = computeMedChangeImpact(allReadings, chg, 14);
        const impactText =
          impact.beforeAvgSys !== null && impact.afterAvgSys !== null
            ? `${impact.beforeAvgSys}/${impact.beforeAvgDia} → ${impact.afterAvgSys}/${impact.afterAvgDia}`
            : impact.afterAvgSys !== null
              ? `After: ${impact.afterAvgSys}/${impact.afterAvgDia}`
              : 'Insufficient data';

        return [
          formatDisplayDate(chg.effectiveDate),
          chg.medicationName,
          formatChangeTypeLabel(chg.changeType),
          `${chg.previousDosage} → ${chg.newDosage}`,
          impactText,
          chg.reason || '—',
        ];
      }),
    });

    nextY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? nextY + 50;
  }

  // Detailed Readings Log
  nextY += 22;
  if (nextY > 660) {
    doc.addPage();
    nextY = 48;
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(17, 28, 34);
  doc.text(`Blood Pressure Readings Log (${readings.length} entries)`, margin, nextY);

  autoTable(doc, {
    startY: nextY + 8,
    margin: { left: margin, right: margin },
    theme: 'striped',
    headStyles: { fillColor: [15, 92, 110], textColor: [255, 255, 255], fontSize: 8 },
    bodyStyles: { fontSize: 8, textColor: [30, 41, 59] },
    head: [['Date & Time', 'BP (mmHg)', 'Pulse', 'PP / MAP', 'Status', 'Context & Notes']],
    body:
      readings.length > 0
        ? readings.map((r) => {
            const cat = classifyBP(r.systolic, r.diastolic);
            const pp = calcPulsePressure(r.systolic, r.diastolic);
            const map = calcMAP(r.systolic, r.diastolic);
            const sym = r.symptoms.filter((s) => s !== 'None').join(', ');
            const context = [
              `${r.arm === 'left' ? 'L' : 'R'} arm`,
              r.posture,
              r.afterMedication ? 'post-med' : 'pre-med',
              sym ? `Symptoms: ${sym}` : '',
              r.notes,
            ]
              .filter(Boolean)
              .join(' · ');

            return [
              `${formatDisplayDate(r.timestamp)}\n${formatTime12h(r.timestamp)}`,
              `${r.systolic} / ${r.diastolic}`,
              `${r.pulse} BPM`,
              `${pp} / ${map}`,
              cat.shortLabel,
              context,
            ];
          })
        : [['No readings recorded in this period.', '', '', '', '', '']],
  });

  const safeName = profile.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'patient';
  doc.save(`clearheart-doctor-report-${safeName}-${startDate}-to-${endDate}.pdf`);
}
