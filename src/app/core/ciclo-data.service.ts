import { Injectable } from '@angular/core';
import { AppUser, Donation, RepairQuote, RepairRequest, ReusableObject, UserRole } from './models';
import { supabase, supabaseConfigured } from './supabase.client';

const KEYS = { user: 'ciclo.user', objects: 'ciclo.objects', requests: 'ciclo.requests', donations: 'ciclo.donations', quotes: 'ciclo.quotes' };
const read = <T>(key: string, fallback: T): T => { try { return JSON.parse(localStorage.getItem(key) || 'null') ?? fallback; } catch { return fallback; } };
const write = (key: string, value: unknown) => localStorage.setItem(key, JSON.stringify(value));

@Injectable({ providedIn: 'root' })
export class CicloDataService {
  user: AppUser | null = null;
  objects: ReusableObject[] = [];
  requests: RepairRequest[] = [];
  donations: Donation[] = [];
  quotes: RepairQuote[] = [];
  readonly onlineBackend = supabaseConfigured;

  async restoreSession(): Promise<void> {
    if (!supabase) { this.user = read<AppUser | null>(KEYS.user, null); return; }
    const { data: { session } } = await supabase.auth.getSession();
    if (session?.user) await this.loadProfile(session.user.id, session.user.email || '');
  }

  private async loadProfile(id: string, email: string): Promise<void> {
    if (!supabase) return;
    const { data, error } = await supabase.from('profiles').select('id, full_name, email, role').eq('id', id).single();
    if (error) throw error;
    this.user = { id, name: data.full_name || email.split('@')[0], email: data.email || email, role: data.role as UserRole };
    write(KEYS.user, this.user);
    await this.refresh();
  }

  async register(name: string, email: string, password: string): Promise<void> {
    if (!supabase) {
      const user: AppUser = { id: crypto.randomUUID(), name, email, role: 'client' };
      this.user = user; write(KEYS.user, user); await this.refresh(); return;
    }
    const { data, error } = await supabase.auth.signUp({ email, password, options: { data: { full_name: name } } });
    if (error) throw error;
    if (data.user && data.session) await this.loadProfile(data.user.id, email);
  }

  async login(email: string, password: string): Promise<void> {
    if (!supabase) {
      const saved = read<AppUser | null>(KEYS.user, null);
      this.user = saved?.email === email ? saved : { id: crypto.randomUUID(), name: email.split('@')[0], email, role: 'client' };
      write(KEYS.user, this.user); await this.refresh(); return;
    }
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
    if (data.user) await this.loadProfile(data.user.id, email);
  }

  async logout(): Promise<void> {
    if (supabase) { const { error } = await supabase.auth.signOut(); if (error) throw error; }
    this.user = null; localStorage.removeItem(KEYS.user);
  }

  async resetPassword(email: string): Promise<void> {
    if (!supabase) throw new Error('Configura Supabase para enviar el correo de recuperación.');
    const { error } = await supabase.auth.resetPasswordForEmail(email);
    if (error) throw error;
  }

  async refresh(): Promise<void> {
    if (!supabase) {
      this.objects = read(KEYS.objects, []); this.requests = read(KEYS.requests, []); this.donations = read(KEYS.donations, []); this.quotes = read(KEYS.quotes, []); return;
    }
    const [objects, requests, donations, quotes] = await Promise.all([
      supabase.from('objects').select('*').order('created_at', { ascending: false }),
      supabase.from('repair_requests').select('*, objects(name)').order('created_at', { ascending: false }),
      supabase.from('donations').select('*, profiles(full_name)').order('created_at', { ascending: false }),
      supabase.from('quotes').select('*').order('created_at', { ascending: false }),
    ]);
    for (const result of [objects, requests, donations, quotes]) if (result.error) throw result.error;
    this.objects = (objects.data || []) as ReusableObject[];
    this.requests = (requests.data || []).map((r: any) => ({ ...r, object_name: r.objects?.name })) as RepairRequest[];
    this.donations = (donations.data || []).map((d: any) => ({ ...d, owner_name: d.profiles?.full_name })) as Donation[];
    this.quotes = (quotes.data || []) as RepairQuote[];
  }

  async addObject(input: Pick<ReusableObject, 'name' | 'category' | 'description' | 'condition'>): Promise<void> {
    if (!this.user) throw new Error('Inicia sesión primero.');
    const row = { ...input, owner_id: this.user.id };
    if (supabase) { const { error } = await supabase.from('objects').insert(row); if (error) throw error; }
    else { this.objects.unshift({ ...row, id: crypto.randomUUID(), created_at: new Date().toISOString() }); write(KEYS.objects, this.objects); }
    await this.refresh();
  }

  async deleteObject(id: string): Promise<void> {
    if (supabase) { const { error } = await supabase.from('objects').delete().eq('id', id); if (error) throw error; }
    else { this.objects = this.objects.filter(x => x.id !== id); write(KEYS.objects, this.objects); }
    await this.refresh();
  }

  async createRepair(objectId: string, details: string): Promise<void> {
    if (!this.user) throw new Error('Inicia sesión primero.');
    const row = { object_id: objectId, owner_id: this.user.id, details, status: 'solicitada' };
    if (supabase) { const { error } = await supabase.from('repair_requests').insert(row); if (error) throw error; }
    else { const obj = this.objects.find(x => x.id === objectId); this.requests.unshift({ ...row, id: crypto.randomUUID(), created_at: new Date().toISOString(), object_name: obj?.name }); write(KEYS.requests, this.requests); }
    await this.refresh();
  }

  async addDonation(input: Pick<Donation, 'title' | 'category' | 'description' | 'condition'>): Promise<void> {
    if (!this.user) throw new Error('Inicia sesión primero.');
    const row = { ...input, owner_id: this.user.id, status: 'disponible' };
    if (supabase) { const { error } = await supabase.from('donations').insert(row); if (error) throw error; }
    else { this.donations.unshift({ ...row, id: crypto.randomUUID(), created_at: new Date().toISOString(), owner_name: this.user.name }); write(KEYS.donations, this.donations); }
    await this.refresh();
  }

  async requestDonation(id: string): Promise<void> {
    const donation = this.donations.find(d => d.id === id);
    if (!donation || !this.user) return;
    if (supabase) { const { error } = await supabase.from('donations').update({ status: 'solicitada' }).eq('id', id); if (error) throw error; }
    else { donation.status = 'solicitada'; write(KEYS.donations, this.donations); }
    await this.refresh();
  }

  async addQuote(requestId: string, amount: number, message: string): Promise<void> {
    if (!this.user) throw new Error('Inicia sesión primero.');
    const row = { request_id: requestId, technician_id: this.user.id, amount, message, status: 'enviada' };
    if (supabase) { const { error } = await supabase.from('quotes').insert(row); if (error) throw error; }
    else { this.quotes.unshift({ ...row, id: crypto.randomUUID(), created_at: new Date().toISOString(), technician_name: this.user.name }); write(KEYS.quotes, this.quotes); }
    await this.refresh();
  }

  async setRepairStatus(id: string, status: string): Promise<void> {
    if (supabase) { const { error } = await supabase.from('repair_requests').update({ status }).eq('id', id); if (error) throw error; }
    else { const item = this.requests.find(x => x.id === id); if (item) item.status = status; write(KEYS.requests, this.requests); }
    await this.refresh();
  }
}
