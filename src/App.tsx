import { useEffect, useMemo, useState } from 'react';
import { CalendarDays, ChevronDown, Compass, LogOut, Search, Settings2, Ticket, UserRound, WalletCards } from 'lucide-react';
import type { User } from '@supabase/supabase-js';
import AuthScreen from './components/AuthScreen';
import AdminPanel from './components/AdminPanel';
import BookingModal from './components/BookingModal';
import BookingsPanel from './components/BookingsPanel';
import EventCard from './components/EventCard';
import { supabase } from './lib/supabase';
import { Event, EventCategory, Booking, EventFormValues, Profile } from './types';

 type View = 'discover' | 'bookings' | 'admin';
 interface Notice { message: string; tone: 'success' | 'error'; }

function errorMessage(error: { message?: string } | null, fallback: string): string {
  const message = error?.message ?? '';
  return message.includes('duplicate') || message.includes('unique') ? 'That event code is already in use.' : message || fallback;
}

function toEventPayload(values: EventFormValues): Omit<Event, 'id'> {
  return { event_code: values.event_code.trim(), name: values.name.trim(), description: values.description.trim(), venue: values.venue.trim(), category: values.category, starts_at: new Date(values.starts_at).toISOString(), ticket_price: Number(values.ticket_price), seats_available: Number(values.seats_available) };
}

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [events, setEvents] = useState<Event[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [view, setView] = useState<View>('discover');
  const [loading, setLoading] = useState(true);
  const [dataLoading, setDataLoading] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [selectedEvent, setSelectedEvent] = useState<Event | null>(null);
  const [bookingPending, setBookingPending] = useState(false);
  const [cancelPendingId, setCancelPendingId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<'all' | EventCategory>('all');
  const [maxPrice, setMaxPrice] = useState('');

  function notify(message: string, tone: 'success' | 'error' = 'success'): void { setNotice({ message, tone }); window.setTimeout(() => setNotice(null), 4200); }

  async function loadData(currentUser: User): Promise<void> {
    setDataLoading(true);
    const [profileResult, eventsResult, bookingsResult] = await Promise.all([
      supabase.from('profiles').select('id, full_name, role').eq('id', currentUser.id).maybeSingle(),
      supabase.from('events').select('*').order('starts_at', { ascending: true }),
      supabase.from('bookings').select('id, event_id, tickets, total_price, booked_at, status, event:events(*)').order('booked_at', { ascending: false }),
    ]);
    if (profileResult.error || eventsResult.error || bookingsResult.error) {
      notify(errorMessage(profileResult.error || eventsResult.error || bookingsResult.error, 'We could not load your event data.'), 'error');
    } else {
      setProfile(profileResult.data as Profile | null);
      setEvents((eventsResult.data ?? []) as Event[]);
      const rawBookings = (bookingsResult.data ?? []) as Array<Omit<Booking, 'event'> & { event: Event[] | Event | null }>;
      setBookings(rawBookings.map((booking) => ({ ...booking, event: Array.isArray(booking.event) ? (booking.event[0] ?? null) : booking.event })));
    }
    setDataLoading(false);
  }

  useEffect(() => {
    let mounted = true;
    supabase.auth.getSession().then(({ data }) => { if (mounted) { setUser(data.session?.user ?? null); setLoading(false); } }).catch(() => { if (mounted) { setLoading(false); notify('We could not connect to your account. Refresh and try again.', 'error'); } });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => { (async () => { if (!mounted) return; setUser(session?.user ?? null); setLoading(false); })(); });
    return () => { mounted = false; listener.subscription.unsubscribe(); };
  }, []);

  useEffect(() => { if (user) void loadData(user); else { setProfile(null); setEvents([]); setBookings([]); } }, [user]);

  const upcomingEvents = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();
    return events.filter((event) => {
      const matchesSearch = !normalizedSearch || [event.name, event.venue, event.category, event.event_code].some((value) => value.toLowerCase().includes(normalizedSearch));
      const matchesCategory = category === 'all' || event.category === category;
      const matchesPrice = !maxPrice || event.ticket_price <= Number(maxPrice);
      return matchesSearch && matchesCategory && matchesPrice && new Date(event.starts_at).getTime() > Date.now();
    });
  }, [events, search, category, maxPrice]);

  async function signOut(): Promise<void> { await supabase.auth.signOut(); setView('discover'); notify('You have been signed out.'); }
  async function bookTickets(tickets: number): Promise<void> { if (!selectedEvent) return; setBookingPending(true); const { error } = await supabase.rpc('book_event', { p_event_id: selectedEvent.id, p_tickets: tickets }); setBookingPending(false); if (error) { notify(errorMessage(error, 'We could not complete that booking.'), 'error'); return; } setSelectedEvent(null); notify('Booking confirmed. Your seats are reserved.'); if (user) await loadData(user); }
  async function cancelBooking(booking: Booking): Promise<void> { if (!window.confirm('Cancel this booking and return the tickets to inventory?')) return; setCancelPendingId(booking.id); const { error } = await supabase.rpc('cancel_booking', { p_booking_id: booking.id }); setCancelPendingId(null); if (error) { notify(errorMessage(error, 'We could not cancel that booking.'), 'error'); return; } notify('Booking cancelled and the seats have been returned.'); if (user) await loadData(user); }
  async function createEvent(values: EventFormValues): Promise<void> { const payload = toEventPayload(values); const { error } = await supabase.from('events').insert(payload); if (error) { notify(errorMessage(error, 'We could not create that event.'), 'error'); return; } notify('Event published.'); if (user) await loadData(user); }
  async function updateEvent(id: string, values: EventFormValues): Promise<void> { const payload = toEventPayload(values); const { error } = await supabase.from('events').update(payload).eq('id', id); if (error) { notify(errorMessage(error, 'We could not update that event.'), 'error'); return; } notify('Event updated.'); if (user) await loadData(user); }
  async function deleteEvent(event: Event): Promise<void> { if (!window.confirm(`Delete “${event.name}”? This cannot be undone.`)) return; const { error } = await supabase.from('events').delete().eq('id', event.id); if (error) { notify(errorMessage(error, 'We could not delete that event.'), 'error'); return; } notify('Event deleted.'); if (user) await loadData(user); }
  async function addSeats(event: Event, seats: number): Promise<void> { const { error } = await supabase.rpc('add_event_seats', { p_event_id: event.id, p_seats: seats }); if (error) { notify(errorMessage(error, 'We could not add seats.'), 'error'); return; } notify(`${seats} seats added to ${event.name}.`); if (user) await loadData(user); }

  if (loading) return <div className="flex min-h-screen items-center justify-center bg-[#0d1b2a] text-sm font-bold text-teal-300">Loading your event space…</div>;
  if (!user) return <div className="relative">{notice && <div className={`fixed right-5 top-5 z-50 max-w-sm rounded-xl border px-4 py-3 text-sm font-semibold shadow-xl ${notice.tone === 'success' ? 'border-teal-200 bg-teal-50 text-teal-900' : 'border-rose-200 bg-rose-50 text-rose-900'}`}>{notice.message}</div>}<AuthScreen onMessage={notify} /></div>;
  const isAdmin = profile?.role === 'admin';

  return <div className="min-h-screen bg-[#f7f9fc] text-slate-800"><header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur"><div className="mx-auto flex max-w-7xl items-center justify-between gap-5 px-6 py-4 lg:px-10"><button className="flex items-center gap-3" onClick={() => setView('discover')}><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0d1b2a] text-teal-300"><Ticket size={21} strokeWidth={2.5} /></span><span className="font-display text-xl font-bold tracking-tight text-[#0d1b2a]">evently</span></button><nav className="hidden items-center gap-1 md:flex"><button className={`rounded-lg px-4 py-2 text-sm font-bold transition ${view === 'discover' ? 'bg-teal-50 text-teal-800' : 'text-slate-500 hover:bg-slate-50 hover:text-slate-800'}`} onClick={() => setView('discover')}><Compass className="mr-2 inline" size={16} />Discover</button><button className={`rounded-lg px-4 py-2 text-sm font-bold transition ${view === 'bookings' ? 'bg-teal-50 text-teal-800' : 'text-slate-500 hover:bg-slate-50 hover:text-slate-800'}`} onClick={() => setView('bookings')}><WalletCards className="mr-2 inline" size={16} />My bookings{bookings.length > 0 && <span className="ml-2 rounded-full bg-teal-600 px-2 py-0.5 text-[10px] text-white">{bookings.filter((booking) => booking.status === 'confirmed').length}</span>}</button>{isAdmin && <button className={`rounded-lg px-4 py-2 text-sm font-bold transition ${view === 'admin' ? 'bg-orange-50 text-orange-800' : 'text-slate-500 hover:bg-slate-50 hover:text-slate-800'}`} onClick={() => setView('admin')}><Settings2 className="mr-2 inline" size={16} />Event studio</button>}</nav><div className="flex items-center gap-3"><div className="hidden text-right sm:block"><p className="text-sm font-bold text-slate-800">{profile?.full_name || user.email?.split('@')[0]}</p><p className="text-xs text-slate-400">{isAdmin ? 'Administrator' : 'Attendee'}</p></div><div className="group relative"><button className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-slate-600" aria-label="Account menu"><UserRound size={18} /><ChevronDown size={13} className="ml-0.5" /></button><div className="invisible absolute right-0 top-12 w-36 translate-y-1 rounded-xl border border-slate-200 bg-white p-1 opacity-0 shadow-xl transition group-hover:visible group-hover:translate-y-0 group-hover:opacity-100"><button className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-bold text-rose-600 hover:bg-rose-50" onClick={() => void signOut()}><LogOut size={15} />Sign out</button></div></div></div></div><div className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-6 pb-3 md:hidden lg:px-10"><button className={`whitespace-nowrap rounded-lg px-3 py-2 text-sm font-bold ${view === 'discover' ? 'bg-teal-50 text-teal-800' : 'text-slate-500'}`} onClick={() => setView('discover')}>Discover</button><button className={`whitespace-nowrap rounded-lg px-3 py-2 text-sm font-bold ${view === 'bookings' ? 'bg-teal-50 text-teal-800' : 'text-slate-500'}`} onClick={() => setView('bookings')}>My bookings</button>{isAdmin && <button className={`whitespace-nowrap rounded-lg px-3 py-2 text-sm font-bold ${view === 'admin' ? 'bg-orange-50 text-orange-800' : 'text-slate-500'}`} onClick={() => setView('admin')}>Event studio</button>}</div></header>{notice && <div className={`fixed right-5 top-20 z-40 max-w-sm rounded-xl border px-4 py-3 text-sm font-semibold shadow-xl ${notice.tone === 'success' ? 'border-teal-200 bg-teal-50 text-teal-900' : 'border-rose-200 bg-rose-50 text-rose-900'}`}>{notice.message}</div>}{view === 'bookings' ? <BookingsPanel bookings={bookings} pendingId={cancelPendingId} onCancel={(booking) => void cancelBooking(booking)} /> : view === 'admin' && isAdmin ? <AdminPanel events={events} pending={dataLoading} onCreate={createEvent} onUpdate={updateEvent} onDelete={deleteEvent} onAddSeats={addSeats} /> : <main><section className="bg-[#0d1b2a] text-white"><div className="hero-grid mx-auto max-w-7xl px-6 pb-14 pt-14 lg:px-10 lg:pb-20 lg:pt-20"><div className="max-w-3xl"><p className="mb-5 flex items-center gap-2 text-sm font-bold uppercase tracking-[0.16em] text-teal-300"><span className="h-2 w-2 rounded-full bg-orange-400" /> The calendar is yours</p><h1 className="font-display text-5xl font-bold leading-[1.05] tracking-tight sm:text-7xl">Make room for <span className="text-teal-300">something good.</span></h1><p className="mt-6 max-w-xl text-lg leading-8 text-slate-300">Find your next concert, conversation, competition, or creative spark.</p></div></div></section><section className="mx-auto max-w-7xl px-6 lg:px-10"><div className="-mt-7 rounded-2xl border border-slate-200 bg-white p-3 shadow-soft"><div className="grid gap-3 lg:grid-cols-[1fr_180px_160px]"><label className="flex items-center gap-3 rounded-xl bg-slate-50 px-4"><Search size={18} className="text-slate-400" /><input className="w-full bg-transparent py-3 text-sm outline-none placeholder:text-slate-400" placeholder="Search events, venues, categories…" value={search} onChange={(event) => setSearch(event.target.value)} /></label><select className="field border-0 bg-slate-50" value={category} onChange={(event) => setCategory(event.target.value as 'all' | EventCategory)}><option value="all">All categories</option>{['concert', 'conference', 'sports', 'theatre', 'workshop', 'festival'].map((item) => <option key={item} value={item}>{item[0].toUpperCase() + item.slice(1)}</option>)}</select><label className="flex items-center gap-2 rounded-xl bg-slate-50 px-4 text-sm text-slate-500">$<input className="w-full bg-transparent py-3 outline-none placeholder:text-slate-400" type="number" min="0" placeholder="Max price" value={maxPrice} onChange={(event) => setMaxPrice(event.target.value)} /></label></div></div></section><section className="mx-auto max-w-7xl px-6 py-12 lg:px-10"><div className="mb-7 flex items-end justify-between gap-4"><div><p className="text-sm font-bold uppercase tracking-[0.14em] text-teal-700">Curated for you</p><h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-slate-900">Upcoming events</h2></div><span className="text-sm font-medium text-slate-500">{upcomingEvents.length} {upcomingEvents.length === 1 ? 'experience' : 'experiences'}</span></div>{dataLoading ? <div className="py-16 text-center text-sm font-semibold text-slate-500">Refreshing your event calendar…</div> : upcomingEvents.length === 0 ? <div className="rounded-3xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center"><CalendarDays className="mx-auto text-teal-600" size={36} /><h3 className="mt-5 font-display text-2xl font-bold text-slate-900">Nothing matches those filters</h3><p className="mt-2 text-sm text-slate-500">Try a different search or clear a filter to see more events.</p><button className="btn-secondary mt-5" onClick={() => { setSearch(''); setCategory('all'); setMaxPrice(''); }}>Clear filters</button></div> : <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">{upcomingEvents.map((event) => <EventCard key={event.id} event={event} onBook={setSelectedEvent} />)}</div>}</section></main>}{selectedEvent && <BookingModal event={selectedEvent} pending={bookingPending} onClose={() => setSelectedEvent(null)} onConfirm={(tickets) => void bookTickets(tickets)} />}</div>;
}
