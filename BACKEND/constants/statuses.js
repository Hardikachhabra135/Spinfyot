const PRE_ENROLLMENT_STATUSES = [
  'New',
  'In Progress',
  'Closed'
];

const ENROLLED_STAGE_STATUSES = [
  'Enrolled',
  'Documents Pending',
  'Documents Verified',
  'Application In Progress',
  'Application Submitted',
  'Visa Processing',
  'Approved',
  'Rejected',
  'Completed',
  'On Hold'
];

const ALL_STUDENT_STATUSES = [
  ...PRE_ENROLLMENT_STATUSES,
  ...ENROLLED_STAGE_STATUSES
];

module.exports = {
  PRE_ENROLLMENT_STATUSES,
  ENROLLED_STAGE_STATUSES,
  ALL_STUDENT_STATUSES
};
