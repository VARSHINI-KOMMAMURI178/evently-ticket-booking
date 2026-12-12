export function validateTicketCount(value: number, seatsAvailable: number): string | null {
  if (!Number.isInteger(value) || value < 1) {
    return 'Choose at least one whole ticket.';
  }
  if (value > seatsAvailable) {
    return `Only ${seatsAvailable} ${seatsAvailable === 1 ? 'seat is' : 'seats are'} available.`;
  }
  return null;
}

export function canBookEvent(startsAt: string, seatsAvailable: number, now = new Date()): boolean {
  return new Date(startsAt).getTime() > now.getTime() && seatsAvailable > 0;
}

export function canCancelBooking(status: string, startsAt: string | null, now = new Date()): boolean {
  return status === 'confirmed' && Boolean(startsAt) && new Date(startsAt as string).getTime() > now.getTime();
}
