import { Injectable, signal } from '@angular/core';
import { AppNotification, AppUser, ChatConversation, ChatMessage, Donation, DonationRequest, RepairQuote, RepairRequest, RepairReview, ReusableObject, TechnicianApplication, TechnicianProfile, UserRole } from './models';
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
  technicianApplications: TechnicianApplication[] = [];
  myTechnicianApplication: TechnicianApplication | null = null;
  notifications: AppNotification[] = [];
  reviews: RepairReview[] = [];
  chatConversations: ChatConversation[] = [];
  chatMessages: ChatMessage[] = [];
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
      this.dataLoadError = `La sesión inició, pero falló la carga de datos: ${this.describeError(loadError)}`;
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
    const [objects, requests, donations, quotes, donationRequests, technicians, applications, notifications, reviews] = await Promise.all([
      supabase.from('objects').select('*').order('created_at', { ascending: false }),
      supabase.from('repair_requests').select('*, objects(name,image_url)').order('created_at', { ascending: false }),
      supabase.from('donations').select('*, profiles(full_name)').order('created_at', { ascending: false }),
      supabase.from('quotes').select('*').order('created_at', { ascending: false }),
      supabase.from('donation_requests').select('*').order('created_at', { ascending: false }),
      supabase.rpc('list_technicians'),
      supabase.from('technician_applications').select('*').order('created_at', { ascending: false }),
      supabase.from('notifications').select('id,title,body,read_at,created_at').order('created_at', { ascending: false }).limit(30),
      supabase.from('reviews').select('*').order('created_at', { ascending: false }),
    ]);
    const namedResults: Array<[string, { error: { message: string; code?: string } | null }]> = [
      ['objects', objects], ['repair_requests', requests], ['donations', donations], ['quotes', quotes],
      ['donation_requests', donationRequests], ['RPC list_technicians', technicians],
      ['technician_applications', applications], ['notifications', notifications], ['reviews', reviews],
    ];
    for (const [source, result] of namedResults) {
      if (result.error) throw new Error(`${source}: ${result.error.message}${result.error.code ? ` (${result.error.code})` : ''}`);
    }
    this.objects = (objects.data || []) as ReusableObject[];
    this.requests = (requests.data || []).map((r: any) => ({ ...r, object_name: r.objects?.name, object_image_url: r.objects?.image_url })) as RepairRequest[];
    this.donations = (donations.data || []).map((d: any) => ({ ...d, owner_name: d.profiles?.full_name })) as Donation[];
    this.quotes = (quotes.data || []) as RepairQuote[];
    this.donationRequests = (donationRequests.data || []) as DonationRequest[];
    this.technicians = (technicians.data || []) as TechnicianProfile[];
    this.technicianApplications = (applications.data || []) as TechnicianApplication[];
    this.myTechnicianApplication = this.technicianApplications.find(a => a.user_id === this.user?.id) || null;
    this.notifications = (notifications.data || []) as AppNotification[];
    this.reviews = (reviews.data || []) as RepairReview[];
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

  async updateObject(id: string, input: Pick<ReusableObject, 'name' | 'category' | 'description' | 'condition'> & { imageFile?: File | null }): Promise<void> {
    if (!this.user || !supabase) throw new Error('Inicia sesión y conecta Supabase antes de editar.');
    const values: Record<string, string> = { name: input.name, category: input.category, description: input.description, condition: input.condition };
    if (input.imageFile) values['image_url'] = await this.uploadImage(input.imageFile);
    const { error } = await supabase.from('objects').update(values).eq('id', id);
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

  async updateDonation(id: string, input: Pick<Donation, 'title' | 'category' | 'description' | 'condition'> & { imageFile?: File | null }): Promise<void> {
    if (!this.user || !supabase) throw new Error('Inicia sesión y conecta Supabase antes de editar.');
    const values: Record<string, string> = { title: input.title, category: input.category, description: input.description, condition: input.condition };
    if (input.imageFile) values['image_url'] = await this.uploadImage(input.imageFile);
    const { error } = await supabase.from('donations').update(values).eq('id', id);
    if (error) throw error;
    await this.refresh();
  }

  async deleteDonation(id: string): Promise<void> {
    if (!supabase) throw new Error('Supabase no está conectado; no se eliminó la publicación.');
    const { error } = await supabase.from('donations').delete().eq('id', id);
    if (error) throw error;
    await this.refresh();
  }

  async setDonationRequestStatus(id: string, status: 'aceptada' | 'rechazada' | 'entregada'): Promise<void> {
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
    const { error } = await supabase.rpc('accept_repair_quote', { p_quote_id: quote.id });
    if (error) throw error;
    await this.refresh();
  }

  async setRepairStatus(id: string, status: string): Promise<void> {
    if (!supabase) throw new Error('Supabase no está conectado; no se actualizó ningún dato.');
    const { error } = await supabase.rpc('set_repair_status', { p_request_id: id, p_status: status }); if (error) throw error;
    await this.refresh();
  }

  async applyAsTechnician(input: { bio: string; specialties: string[]; serviceArea: string; phone: string }): Promise<void> {
    if (!supabase) throw new Error('Supabase no está conectado.');
    const { error } = await supabase.rpc('submit_technician_application', { p_bio: input.bio.trim(), p_specialties: input.specialties, p_service_area: input.serviceArea.trim(), p_phone: input.phone.trim() });
    if (error) throw error;
    await this.refresh();
  }

  async reviewTechnicianApplication(id: string, approve: boolean, note = ''): Promise<void> {
    if (!supabase) throw new Error('Supabase no está conectado.');
    const { error } = await supabase.rpc('review_technician_application', { p_application_id: id, p_approve: approve, p_note: note });
    if (error) throw error;
    await this.refresh();
    const currentUser = this.user;
    if (approve && currentUser && currentUser.id === this.technicianApplications.find(a => a.id === id)?.user_id) await this.loadProfileAndData(currentUser.id, currentUser.email);
  }

  async submitReview(requestId: string, technicianId: string, rating: number, comment: string): Promise<void> {
    if (!supabase || !this.user) throw new Error('Inicia sesión primero.');
    const { error } = await supabase.from('reviews').insert({ request_id: requestId, reviewer_id: this.user.id, technician_id: technicianId, rating, comment: comment.trim() || null });
    if (error) throw error;
    await this.refresh();
  }

  async markNotificationRead(id: string): Promise<void> {
    if (!supabase) throw new Error('Supabase no está conectado.');
    const { error } = await supabase.rpc('mark_notification_read', { p_notification_id: id });
    if (error) throw error;
    await this.refresh();
  }

  async refreshNotifications(): Promise<void> {
    if (!supabase || !this.user) return;
    const { data, error } = await supabase.from('notifications').select('id,title,body,read_at,created_at')
      .order('created_at', { ascending: false }).limit(30);
    if (error) throw error;
    this.notifications = (data || []) as AppNotification[];
    this.notifyView();
  }

  async loadChatConversations(): Promise<void> {
    if (!supabase || !this.user) throw new Error('Inicia sesión y conecta Supabase para abrir el chat.');
    const { data, error } = await supabase.rpc('list_my_conversations');
    if (error) throw error;
    this.chatConversations = (data || []) as ChatConversation[];
    this.notifyView();
  }

  async startChatWithTechnician(technicianId: string): Promise<string> {
    if (!supabase || !this.user || this.user.role !== 'client') throw new Error('Solo un cliente puede iniciar un chat con un técnico.');
    const { data, error } = await supabase.rpc('start_technician_conversation', { p_technician_id: technicianId });
    if (error) throw error;
    if (!data) throw new Error('No se pudo abrir la conversación.');
    await this.loadChatConversations();
    return data as string;
  }

  async startDonationConversation(donationRequestId: string): Promise<string> {
    if (!supabase || !this.user || this.user.role !== 'client') throw new Error('Inicia sesión como usuario para coordinar una donación.');
    const { data, error } = await supabase.rpc('start_donation_conversation', { p_donation_request_id: donationRequestId });
    if (error) throw error;
    if (!data) throw new Error('No se pudo abrir el chat de la donación.');
    await this.loadChatConversations();
    return data as string;
  }

  async loadChatMessages(conversationId: string): Promise<void> {
    if (!supabase || !this.user) throw new Error('Inicia sesión y conecta Supabase para ver los mensajes.');
    const { data, error } = await supabase.from('conversation_messages').select('id,conversation_id,sender_id,body,created_at')
      .eq('conversation_id', conversationId).order('created_at', { ascending: true });
    if (error) throw error;
    this.chatMessages = (data || []) as ChatMessage[];
    this.notifyView();
  }

  async sendChatMessage(conversationId: string, body: string): Promise<void> {
    if (!supabase || !this.user) throw new Error('Inicia sesión y conecta Supabase para enviar mensajes.');
    const message = body.trim();
    if (!message || message.length > 2000) throw new Error('Escribe un mensaje de 1 a 2,000 caracteres.');
    const { error } = await supabase.from('conversation_messages').insert({ conversation_id: conversationId, sender_id: this.user.id, body: message });
    if (error) throw error;
    await Promise.all([this.loadChatMessages(conversationId), this.loadChatConversations(), this.refreshNotifications()]);
  }

  subscribeToChat(conversationId: string, onNewMessage: () => void): () => void {
    if (!supabase) return () => undefined;
    const channel = supabase.channel(`chat:${conversationId}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'conversation_messages', filter: `conversation_id=eq.${conversationId}` }, () => onNewMessage())
      .subscribe();
    return () => { void supabase?.removeChannel(channel); };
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

  private clearData(): void { this.objects = []; this.requests = []; this.donations = []; this.quotes = []; this.donationRequests = []; this.technicians = []; this.technicianApplications = []; this.myTechnicianApplication = null; this.notifications = []; this.reviews = []; this.chatConversations = []; this.chatMessages = []; this.dataLoadError = ''; this.notifyView(); }
  private describeError(error: unknown): string {
    if (error instanceof Error) return error.message;
    if (error && typeof error === 'object' && 'message' in error) return String((error as { message: unknown }).message);
    try { return JSON.stringify(error) || 'error desconocido'; } catch { return 'error desconocido'; }
  }
  private notifyView(): void { this.revision.update(value => value + 1); }
}
