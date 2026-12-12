import { CalendarDays, MapPin, Ticket } from 'lucide-react';
import { canBookEvent } from '../lib/bookingRules';
import { Event } from '../types';

interface EventCardProps {
  event: Event;
  onBook: (event: Event) => void;
}

function formatEventDate(value: string): string {
  return new Intl.DateTimeFormat('en', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(value));
}

function formatEventTime(value: string): string {
  return new Intl.DateTimeFormat('en', { hour: 'numeric', minute: '2-digit' }).format(new Date(value));
}

const categoryColors: Record<Event['category'], string> = {
  concert: 'bg-orange-100 text-orange-800', conference: 'bg-sky-100 text-sky-800', sports: 'bg-emerald-100 text-emerald-800', theatre: 'bg-rose-100 text-rose-800', workshop: 'bg-amber-100 text-amber-800', festival: 'bg-cyan-100 text-cyan-800',
};

export default function EventCard({ event, onBook }: EventCardProps) {
  const bookable = canBookEvent(event.starts_at, event.seats_available);
  const soldOut = event.seats_available === 0;
  return <article className="group flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition duration-300 hover:-translate-y-1 hover:shadow-soft">
    <div className="relative h-2 bg-gradient-to-r from-teal-500 via-cyan-500 to-sky-500" />
    <div className="flex flex-1 flex-col p-6">
      <div className="mb-5 flex items-start justify-between gap-3"><span className={`rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-[0.12em] ${categoryColors[event.category]}`}>{event.category}</span><span className="font-mono text-xs font-bold tracking-wide text-slate-400">{event.event_code}</span></div>
      <h3 className="font-display text-2xl font-bold leading-tight tracking-tight text-slate-900">{event.name}</h3>
      <p className="mt-3 min-h-[48px] text-sm leading-6 text-slate-500">{event.description || 'A memorable experience is waiting for you.'}</p>
      <div className="mt-6 space-y-3 border-t border-slate-100 pt-5 text-sm text-slate-600"><p className="flex items-center gap-3"><CalendarDays size={17} className="shrink-0 text-teal-600" /><span>{formatEventDate(event.starts_at)} · {formatEventTime(event.starts_at)}</span></p><p className="flex items-center gap-3"><MapPin size={17} className="shrink-0 text-teal-600" /><span>{event.venue}</span></p></div>
      <div className="mt-auto flex items-end justify-between gap-4 border-t border-slate-100 pt-6"><div><p className="text-xs font-bold uppercase tracking-[0.1em] text-slate-400">From</p><p className="mt-1 text-xl font-bold text-slate-900">${event.ticket_price.toFixed(2)} <span className="text-xs font-medium text-slate-400">/ ticket</span></p><p className="mt-1 text-xs text-slate-500">{soldOut ? 'Sold out' : `${event.seats_available} seats left`}</p></div><button className="btn-primary px-5" disabled={!bookable} onClick={() => onBook(event)}>{soldOut ? 'Sold out' : 'Book tickets'} <Ticket size={16} /></button></div>
    </div>
  </article>;
}
