export const PRE_ENROLLMENT_STATUSES = [
  'New',
  'In Progress',
  'Closed'
];

export const ENROLLED_STAGE_STATUSES = [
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

export const ALL_STUDENT_STATUSES = [
  ...PRE_ENROLLMENT_STATUSES,
  ...ENROLLED_STAGE_STATUSES
];

export function getStatusBadgeClass(status) {
  switch (status) {
    case 'Enrolled':
    case 'Documents Verified':
    case 'Approved':
    case 'Completed':
      return 'bg-green-100 text-green-800 border-green-200';
    case 'Documents Pending':
    case 'On Hold':
      return 'bg-amber-100 text-amber-800 border-amber-200';
    case 'Application In Progress':
    case 'Application Submitted':
    case 'Visa Processing':
    case 'In Progress':
      return 'bg-blue-100 text-blue-800 border-blue-200';
    case 'Rejected':
    case 'Closed':
      return 'bg-red-100 text-red-800 border-red-200';
    default:
      return 'bg-slate-100 text-slate-800 border-slate-200';
  }
}
