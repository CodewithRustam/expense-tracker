const IST_TIME_ZONE = 'Asia/Kolkata';

/**
 * Returns today's date formatted as YYYY-MM-DD in IST (Asia/Kolkata).
 */
export function getTodayIstDateString(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: IST_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(new Date());
}

/**
 * Returns current month code as YYYY-MM in IST (Asia/Kolkata).
 */
export function getCurrentIstMonthCode(): string {
  return getTodayIstDateString().slice(0, 7);
}

/**
 * Extracts YYYY-MM-DD directly from an ISO/date string without timezone shifting.
 */
export function extractDateCode(value?: string | null): string | null {
  if (!value) return null;
  const match = value.match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : null;
}

export interface EligibilityMember {
  joinedDateIst?: string;
  leftDateIst?: string | null;
  joinedDate?: string;
  leftDate?: string;
}

/**
 * Checks whether a room member was active on the selected expense date (YYYY-MM-DD).
 */
export function checkMemberEligibilityOnDate(
  member: EligibilityMember,
  expenseDateValue?: string | null
): { eligible: boolean; reason: string } {
  const expDateCode = extractDateCode(expenseDateValue);
  if (!expDateCode) return { eligible: true, reason: '' };

  const joinedCode = extractDateCode(member.joinedDateIst) || extractDateCode(member.joinedDate);
  if (joinedCode && joinedCode > expDateCode) {
    return { eligible: false, reason: 'Joined Later' };
  }

  const leftCode = extractDateCode(member.leftDateIst) || extractDateCode(member.leftDate);
  if (leftCode && leftCode < expDateCode) {
    return { eligible: false, reason: 'Left Group' };
  }

  return { eligible: true, reason: '' };
}
