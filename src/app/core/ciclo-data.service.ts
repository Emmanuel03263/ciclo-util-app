import { Injectable, signal } from '@angular/core';
import { AppUser, Donation, DonationRequest, RepairQuote, RepairRequest, ReusableObject, TechnicianProfile, UserRole } from './models';
import { supabase, supabaseConfigured } from './supabase.client';

@Injectable({ providedIn: 'root' })
export class CicloDataService {
  user: AppUser | null = null;
  objects: ReusableObject[] = [];
  requests: RepairRequest[] = [];
  donations: Donation[] = [];
  quotes: RepairQuote[] = [];
  donationRequests: DonationRequest[] = [];
  technicians: TechnicianProfile[] = [];
  dataLoadError = '';
  readonly revision = signal(0);
  readonly onlineBackend = supabaseConfigured;

  async restoreSession(): Promise<void> {
    if (!supabase) { this.user = null; this.clearData(); return; }
    const { data: { session } } = await supabase.auth.getSession();
    if (session?.user) {
      this.setProvisionalUser(session.user.id, session.user.email || '', session.user.user_metadata?.['full_name']);
      void this.loadProfileAndData(session.user.id, session.user.email || '');
    }
  }

  private setProvisionalUser(id: string, email: string, fullName?: string): void {
    this.user = { id, name: fullName || email.split('@')[0], email, role: 'client' };
    this.notifyView();
  }

  private async loadProfileAndData(id: string, email: string): Promise<void> {
    if (!supabase) return;
    try {
      const { data, error } = await supabase.from('profiles').select('id, full_name, email, role').eq('id', id).single();
      if (error) throw error;
      this.user = { id, name: data.full_name || email.split('@')[0], email: data.email || email, role: data.role as UserRole };
      this.notifyView();
      await this.refresh();
      this.dataLoadError = '';
      this.notifyView();
    } catch (loadError) {
      this.dataLoadError = `La sesión inició, pero no se pudieron cargar el perfil o los datos: ${loadError instanceof Error ? loadError.message : 'error de conexión'}`;
      this.notifyView();
    }
  }

  async register(name: string, email: string, password: string): Promise<void> {
    if (!supabase) throw new Error('Conecta Supabase antes de crear una cuenta.');
    const { data, error } = await supabase.auth.signUp({ email, password, options: { data: { full_name: name }, emailRedirectTo: window.location.origin } });
    if (error) throw error;
    if (data.session) {
      await supabase.auth.signOut();
      throw new Error('Activa “Confirm email” en la configuración de Email de Supabase. La cuenta debe confirmar que controla ese correo antes de iniciar sesión.');
    }
  }

  async login(email: string, password: string): Promise<void> {
    if (!supabase) throw new Error('Conecta Supabase antes de iniciar sesión. Solo podrás entrar con una cuenta registrada allí.');
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
    if (!data.user) throw new Error('Supabase no devolvió el usuario autenticado. Intenta iniciar sesión de nuevo.');
    this.dataLoadError = '';
    this.setProvisionalUser(data.user.id, email, data.user.user_metadata?.['full_name']);
    void this.loadProfileAndData(data.user.id, email);
  }

  async logout(): Promise<void> {
    if (supabase) { const { error } = await supabase.auth.signOut(); if (error) throw error; }
    this.user = null; this.clearData(); this.dataLoadError = '';
  }

  async resetPassword(email: string): Promise<void> {
    if (!supabase) throw new Error('Configura Supabase para enviar el correo de recuperación.');
    const { error } = await supabase.auth.resetPasswordForEmail(email);
    if (error) throw error;
  }

  async resendConfirmation(email: string): Promise<void> {
    if (!supabase) throw new Error('Conecta Supabase para reenviar la confirmación.');
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email,
      options: { emailRedirectTo: window.location.origin },
    });
    if (error) throw error;
  }

  async refresh(): Promise<void> {
    if (!supabase) { this.clearData(); return; }
    const [objects, requests, donations, quotes, donationRequests, technicians] = await Promise.all([
      supabase.from('objects').select('*').order('created_at', { ascending: false }),
      supabase.from('repair_requests').select('*, objects(name,image_url)').order('created_at', { ascending: false }),
      supabase.from('donations').select('*, profiles(full_name)').order('created_at', { ascending: false }),
      supabase.from('quotes').select('*').order('created_at', { ascending: false }),
      supabase.from('donation_requests').select('*').order('created_at', { ascending: false }),
      supabase.rpc('list_technicians'),
    ]);
    for (const result of [objects, requests, donations, quotes, donationRequests, technicians]) if (result.error) throw result.error;
    this.objects = (objects.data || []) as ReusableObject[];
    this.requests = (requests.data || []).map((r: any) => ({ ...r, object_name: r.objects?.name, object_image_url: r.objects?.image_url })) as RepairRequest[];
    this.donations = (donations.data || []).map((d: any) => ({ ...d, owner_name: d.profiles?.full_name })) as Donation[];
    this.quotes = (quotes.data || []) as RepairQuote[];
    this.donationRequests = (donationRequests.data || []) as DonationRequest[];
    this.technicians = (technicians.data || []) as TechnicianProfile[];
    this.notifyView();
  }

  async addObject(input: Pick<ReusableObject, 'name' | 'category' | 'description' | 'condition'> & { imageFile: File }): Promise<void> {
    if (!this.user) throw new Error('Inicia sesión primero.');
    if (!supabase) throw new Error('Supabase no está conectado; no se guardó ningún dato.');
    const image_url = await this.uploadImage(input.imageFile);
    const { imageFile: _imageFile, ...objectData } = input;
    const { error } = await supabase.from('objects').insert({ ...objectData, image_url, owner_id: this.user.id });
    if (error) throw error;
    await this.refresh();
  }

  async deleteObject(id: string): Promise<void> {
    if (!supabase) throw new Error('Supabase no está conectado; no se eliminó ningún dato.');
    const { error } = await supabase.from('objects').delete().eq('id', id); if (error) throw error;
    await this.refresh();
  }

  async createRepair(objectId: string, details: string): Promise<void> {
    if (!this.user) throw new Error('Inicia sesión primero.');
    const row = { object_id: objectId, owner_id: this.user.id, details, status: 'solicitada' };
    if (!supabase) throw new Error('Supabase no está conectado; no se guardó ningún dato.');
    const { error } = await supabase.from('repair_requests').insert(row); if (error) throw error;
    await this.refresh();
  }

  async addDonation(input: Pick<Donation, 'title' | 'category' | 'description' | 'condition'> & { imageFile: File }): Promise<void> {
    if (!this.user) throw new Error('Inicia sesión primero.');
    if (!supabase) throw new Error('Supabase no está conectado; no se guardó ningún dato.');
    const image_url = await this.uploadImage(input.imageFile);
    const { imageFile: _imageFile, ...donationData } = input;
    const { error } = await supabase.from('donations').insert({ ...donationData, image_url, owner_id: this.user.id, status: 'disponible' });
    if (error) throw error;
    await this.refresh();
  }

  async setDonationRequestStatus(id: string, status: 'aceptada' | 'rechazada'): Promise<void> {
    if (!supabase) throw new Error('Supabase no está conectado; no se actualizó la solicitud.');
    const { error } = await supabase.from('donation_requests').update({ status }).eq('id', id);
    if (error) throw error;
    await this.refresh();
  }

  async requestDonation(id: string): Promise<void> {
    const donation = this.donations.find(d => d.id === id);
    if (!donation || !this.user) return;
    if (this.donationRequests.some(r => r.donation_id === id && r.requester_id === this.user?.id)) return;
    const row = { donation_id: id, requester_id: this.user.id, status: 'pendiente' };
    if (!supabase) throw new Error('Supabase no está conectado; no se guardó ningún dato.');
    const { error } = await supabase.from('donation_requests').insert(row); if (error) throw error;
    await this.refresh();
  }

  async addQuote(requestId: string, amount: number, message: string): Promise<void> {
    if (!this.user) throw new Error('Inicia sesión primero.');
    const row = { request_id: requestId, technician_id: this.user.id, amount, message, status: 'enviada' };
    if (!supabase) throw new Error('Supabase no está conectado; no se guardó ningún dato.');
    const { error } = await supabase.from('quotes').insert(row); if (error) throw error;
    await this.refresh();
  }

  async acceptQuote(quote: RepairQuote): Promise<void> {
    if (!supabase) throw new Error('Supabase no está conectado; no se actualizó ningún dato.');
    const { error: quoteError } = await supabase.from('quotes').update({ status: 'aceptada' }).eq('id', quote.id);
    if (quoteError) throw quoteError;
    const { error } = await supabase.from('repair_requests').update({ technician_id: quote.technician_id, status: 'aprobada' }).eq('id', quote.request_id);
    if (error) throw error;
    await this.refresh();
  }

  async setRepairStatus(id: string, status: string): Promise<void> {
    if (!supabase) throw new Error('Supabase no está conectado; no se actualizó ningún dato.');
    const { error } = await supabase.from('repair_requests').update({ status }).eq('id', id); if (error) throw error;
    await this.refresh();
  }

  hasRequestedDonation(id: string): boolean { return !!this.user && this.donationRequests.some(r => r.donation_id === id && r.requester_id === this.user?.id); }

  private async uploadImage(file: File): Promise<string> {
    if (!supabase || !this.user) throw new Error('Inicia sesión antes de subir una foto.');
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) throw new Error('Usa una foto JPG, PNG o WebP.');
    if (file.size > 5 * 1024 * 1024) throw new Error('La foto debe pesar 5 MB o menos.');
    const extension = file.type.split('/')[1]?.replace('jpeg', 'jpg') || 'jpg';
    const path = `${this.user.id}/${crypto.randomUUID()}.${extension}`;
    const { error } = await supabase.storage.from('ciclo-util-images').upload(path, file, { contentType: file.type, upsert: false });
    if (error) throw error;
    return supabase.storage.from('ciclo-util-images').getPublicUrl(path).data.publicUrl;
  }

  private clearData(): void { this.objects = []; this.requests = []; this.donations = []; this.quotes = []; this.donationRequests = []; this.technicians = []; this.dataLoadError = ''; this.notifyView(); }
  private notifyView(): void { this.revision.update(value => value + 1); }
}
