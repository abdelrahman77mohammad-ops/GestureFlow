// Demonstration data only. Every patient here is invented, and the passwords are for the demo accounts.
export const DEMO_USERS = [
  { username: 'dr.mohamed', fullName: 'Dr. Mohamed Ali', role: 'surgeon', password: 'Surgeon@251' },
  { username: 'dr.youssef', fullName: 'Dr. Youssef Adel', role: 'surgeon', password: 'Surgeon@252' },
  { username: 'nurse.mariam', fullName: 'Mariam Mostafa', role: 'staff', password: 'Staff@251' },
  { username: 'nurse.nour', fullName: 'Nour Khaled', role: 'staff', password: 'Staff@252', active: false },
  { username: 'admin.omar', fullName: 'Omar Khaled', role: 'admin', password: 'Admin@251' },
];

export const PATIENTS = [
  { mrn: '40213', name: 'Sara Mahmoud', age: 58, sex: 'F', allergy: 'Penicillin allergy', procedure: 'Right upper lobectomy', room: 'OR 4', start: '08:30',
    images: [['Chest PA, today', 'chest-nodule.jpg'], ['Chest PA, 6 months ago', 'chest-normal.jpg'], ['Chest CT, axial slice', 'ct-chest.jpg']],
    labs: [['Hemoglobin', 11.8, 'g/dL', 12, 15.5], ['Creatinine', 0.9, 'mg/dL', 0.6, 1.1], ['CRP', 18, 'mg/L', 0, 5], ['Platelets', 265, '10^9/L', 150, 400], ['INR', 1.0, '', 0.8, 1.2], ['Potassium', 4.1, 'mmol/L', 3.5, 5.1]],
    notes: ['Anticoagulant held for 48 hours as planned.', 'Pre-op review complete. Consent signed.'] },
  { mrn: '40877', name: 'Ahmed Hassan', age: 34, sex: 'M', allergy: null, procedure: 'Tibia fracture fixation', room: 'OR 2', start: '10:00',
    images: [['Lower leg AP, today', 'leg-fracture.jpg'], ['Lower leg, healthy side', 'leg-normal.jpg'], ['Chest PA, pre-op', 'chest-normal.jpg']],
    labs: [['Hemoglobin', 14.6, 'g/dL', 13.5, 17.5], ['Creatinine', 1.5, 'mg/dL', 0.7, 1.3], ['CRP', 3.1, 'mg/L', 0, 5], ['Platelets', 310, '10^9/L', 150, 400], ['Glucose', 92, 'mg/dL', 70, 100]],
    notes: ['Compartment pressures normal on admission.'] },
  { mrn: '41350', name: 'Mona Ibrahim', age: 71, sex: 'F', allergy: 'Latex allergy', procedure: 'Meningioma resection', room: 'OR 1', start: '11:30',
    images: [['Head CT, axial slice', 'ct-head.jpg'], ['Head CT, lower slice', 'ct-head-low.jpg'], ['Chest PA, pre-op', 'chest-normal.jpg']],
    labs: [['Hemoglobin', 12.9, 'g/dL', 12, 15.5], ['Sodium', 131, 'mmol/L', 135, 145], ['Potassium', 4.4, 'mmol/L', 3.5, 5.1], ['Glucose', 148, 'mg/dL', 70, 100], ['INR', 1.1, '', 0.8, 1.2]],
    notes: ['Steroids started two days before surgery.'] },
  { mrn: '41022', name: 'Ahmed Samir', age: 45, sex: 'M', allergy: 'Iodine contrast allergy', procedure: 'Chest wall biopsy', room: 'OR 4', start: '13:00',
    images: [['Chest CT, axial slice', 'ct-chest.jpg'], ['Chest PA, today', 'chest-normal.jpg']],
    labs: [['Hemoglobin', 15.1, 'g/dL', 13.5, 17.5], ['Creatinine', 1.0, 'mg/dL', 0.7, 1.3], ['White cells', 12.4, '10^9/L', 4, 11], ['INR', 1.0, '', 0.8, 1.2]],
    notes: [] },
];

// FR 21: the safe range of every setting
export const SETTINGS = [
  { key: 'armingHold', label: 'Arming hold time', unit: 's', value: 1, min: 0.5, max: 3, step: 0.1 },
  { key: 'autoDisarm', label: 'Auto-disarm time', unit: 's', value: 10, min: 5, max: 30, step: 1 },
  { key: 'confirmTime', label: 'Confirmation time', unit: 's', value: 8, min: 4, max: 15, step: 1 },
  { key: 'minTracking', label: 'Minimum tracking confidence', unit: '%', value: 60, min: 50, max: 90, step: 1 },
  { key: 'minSpeech', label: 'Minimum speech confidence', unit: '%', value: 60, min: 50, max: 90, step: 1 },
  { key: 'swipeSpeed', label: 'Swipe speed threshold', unit: 'hand-sizes/s', value: 6, min: 4, max: 10, step: 0.5 },
  { key: 'swipeDistance', label: 'Swipe distance threshold', unit: 'hand-sizes', value: 1.5, min: 1, max: 3, step: 0.1 },
];

// FR 6.1: the fixed list. [phrase, command, what it does, shown on the quick-reference card]
export const VOICE_COMMANDS = [
  ['next image', 'nextImage', 'Show the next image', true], ['next', 'nextImage', '', false],
  ['previous image', 'previousImage', 'Show the previous image', true], ['go back', 'previousImage', '', false],
  ['zoom in', 'zoomIn', 'Make the image larger', true], ['zoom out', 'zoomOut', 'Make the image smaller', true],
  ['previous', 'previousImage', '', false], ['make it bigger', 'zoomIn', '', false], ['make it smaller', 'zoomOut', '', false],
  ['reset view', 'resetView', 'Return to 100%, centred', true], ['undo', 'undo', 'Undo the last view change', true],
  ['open lab results', 'openLabs', 'Show the lab results', true], ['show lab results', 'openLabs', '', false], ['open labs', 'openLabs', '', false],
  ['open notes', 'openNotes', 'Show the saved notes', true], ['show notes', 'openNotes', '', false],
  ['start note', 'startNote', 'Start dictating a note', true], ['end note', 'endNote', 'Stop dictating', true],
  ['save note', 'saveNote', 'Save the draft (asks first)', true], ['discard note', 'discardNote', 'Remove the draft (asks first)', true],
  ['confirm', 'confirm', 'Approve the open question', true], ['cancel', 'cancel', 'Refuse the open question', true],
  ['standby', 'standby', 'Turn gesture control off', true], ['stand by', 'standby', '', false],
  ['help', 'help', 'Open this card', true],
];
