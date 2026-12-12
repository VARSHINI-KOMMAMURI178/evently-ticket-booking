import { FormEvent, useEffect, useState } from 'react';
import { Minus, Plus, Ticket, X } from 'lucide-react';
import { validateTicketCount } from '../lib/bookingRules';
import { Event } from '../types';

interface BookingModalProps {
  event: Event;
  pending: boolean;
  onClose: () => void;
  onConfirm: (tickets: number) => void;
}

export default function BookingModal({ event, pending, onClose, onConfirm }: BookingModalProps) {
  const [tickets, setTickets] = useState(1);
  const error = validateTicketCount(tickets, event.seats_available);
  const total = (event.ticket_price * tickets).toFixed(2);

  useEffect(() => {
    function handleKeyDown(keyEvent: KeyboardEvent): void {
      if (keyEvent.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  function submit(eventObject: FormEvent<HTMLFormElement>): void {
    eventObject.preventDefault();
    if (!error) onConfirm(tickets);
  }

  return <div className="modal-backdrop fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-4 sm:items-center" onMouseDown={(mouseEvent) => { if (mouseEvent.target === mouseEvent.currentTarget) onClose(); }}>
    <div className="modal-card w-full max-w-md overflow-hidden rounded-3xl bg-white shadow-2xl"><div className="flex items-center justify-between border-b border-slate-100 px-6 py-5"><div><p className="text-xs font-bold uppercase tracking-[0.14em] text-teal-700">Reserve your place</p><h2 className="mt-1 font-display text-xl font-bold text-slate-900">{event.name}</h2></div><button className="rounded-full p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700" onClick={onClose} aria-label="Close booking dialog"><X size={20} /></button></div>
      <form onSubmit={submit} className="p-6"><div className="rounded-2xl bg-slate-50 p-5"><div className="flex items-center justify-between"><span className="text-sm font-medium text-slate-600">Number of tickets</span><Ticket size={20} className="text-teal-600" /></div><div className="mt-5 flex items-center justify-between"><button type="button" className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 transition hover:border-teal-300 hover:text-teal-700 disabled:opacity-40" disabled={tickets <= 1} onClick={() => setTickets((current) => current - 1)} aria-label="Decrease tickets"><Minus size={18} /></button><span className="font-display text-4xl font-bold text-slate-900">{tickets}</span><button type="button" className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 transition hover:border-teal-300 hover:text-teal-700 disabled:opacity-40" disabled={tickets >= event.seats_available} onClick={() => setTickets((current) => current + 1)} aria-label="Increase tickets"><Plus size={18} /></button></div><p className="mt-4 text-center text-xs text-slate-500">{event.seats_available} seats available at ${event.ticket_price.toFixed(2)} each</p></div><div className="mt-6 flex items-center justify-between border-b border-slate-100 pb-5"><span className="text-sm text-slate-500">Total today</span><span className="font-display text-2xl font-bold text-slate-900">${total}</span></div>{error && <p className="mt-4 text-sm font-medium text-rose-600">{error}</p>}<button className="btn-primary mt-6 w-full py-3.5" disabled={pending || Boolean(error)}>{pending ? 'Confirming…' : 'Confirm booking'}</button></form>
    </div>
  </div>;
}
