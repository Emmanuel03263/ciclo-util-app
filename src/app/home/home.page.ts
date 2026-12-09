import { ChangeDetectorRef, Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { IonContent } from '@ionic/angular';
import { CicloDataService } from '../core/ciclo-data.service';
import { ChatConversation, Donation, RepairQuote, RepairRequest, ReusableObject, TechnicianProfile } from '../core/models';

type Section = 'inicio' | 'objetos' | 'tecnicos' | 'reparaciones' | 'donaciones' | 'perfil' | 'admin' | 'notificaciones' | 'chat';
@Component({ selector: 'app-home', templateUrl: './home.page.html', styleUrls: ['./home.page.scss'], imports: [CommonModule, FormsModule, IonContent] })
export class HomePage implements OnInit, OnDestroy {
  section: Section = 'inicio';
  authMode: 'login' | 'register' = 'login';
  showAuth = false;
  showResendConfirmation = false;
  busy = false;
  notice = '';
  error = '';
  formName = ''; formEmail = ''; formPassword = '';
  objectName = ''; objectCategory = ''; objectOtherCategory = ''; objectDescription = ''; objectCondition = 'Dañado'; objectOtherCondition = '';
  editingObjectId: string | null = null;
  objectPhoto: File | null = null; objectPhotoPreview = '';
  repairObjectId = ''; repairDetails = '';
  donationTitle = ''; donationCategory = ''; donationOtherCategory = ''; donationDescription = ''; donationCondition = 'Usado, funciona'; donationOtherCondition = '';
  editingDonationId: string | null = null;
  donationPhoto: File | null = null; donationPhotoPreview = '';
  quoteRequestId = ''; quoteAmount = ''; quoteMessage = '';
  selectedObject: ReusableObject | null = null;
  selectedDonation: Donation | null = null;
  orientationText = '';
  technicianBio = ''; technicianSpecialties: string[] = []; technicianOtherSpecialty = ''; technicianArea = ''; technicianPhone = '';
  reviewRequestId = ''; reviewRating = 5; reviewComment = '';
  activeChatConversationId: string | null = null;
  chatDraft = '';
  chatLoading = false;
  chatSending = false;
  private stopChatSubscription: (() => void) | null = null;
  readonly specialtyOptions = ['Computadoras', 'Celulares', 'Tablets', 'Electrodomésticos', 'Muebles', 'Refrigeración', 'Electricidad', 'Otro'];
  readonly categories = ['Computadora', 'Celular', 'Electrodoméstico', 'Mueble', 'Ropa', 'Otro'];
  readonly objectConditionOptions = ['Dañado', 'No enciende', 'Funciona parcialmente', 'Usado, funciona', 'Otro'];
  readonly donationConditionOptions = ['Usado, funciona', 'Necesita reparación', 'Para piezas', 'Para reciclar', 'Otro'];
  get isOtherSpecialtySelected(): boolean { return this.technicianSpecialties.includes('Otro'); }
  get todayLabel(): string { return new Intl.DateTimeFormat('es-DO', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date()).toUpperCase(); }
  constructor(public data: CicloDataService, private cdr: ChangeDetectorRef) {}
  async ngOnInit(): Promise<void> { try { await this.data.restoreSession(); } catch (e) { this.fail(e); } }
  go(section: Section): void { if (section !== 'chat') this.closeChatSubscription(); this.section = section; this.notice = ''; this.error = ''; }
  ngOnDestroy(): void { this.closeChatSubscription(); }
  openAuth(mode: 'login' | 'register'): void { this.authMode = mode; this.showAuth = true; this.error = ''; }
  async submitAuth(): Promise<void> {
    this.busy = true; this.error = ''; this.showResendConfirmation = false;
    try {
      if (this.authMode === 'register') {
        if (!this.formName.trim() || !this.formEmail.trim() || this.formPassword.length < 8) throw new Error('Completa nombre, correo y contraseña de 8 caracteres como mínimo.');
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(this.formEmail.trim())) throw new Error('Escribe un correo electrónico válido al que tengas acceso.');
        await this.data.register(this.formName.trim(), this.formEmail.trim(), this.formPassword);
        this.notice = this.data.onlineBackend && !this.data.user ? 'Revisa tu correo para confirmar la cuenta y luego inicia sesión.' : 'Cuenta creada. ¡Bienvenido a Ciclo Útil!';
      } else {
        if (!this.formEmail.trim() || !this.formPassword) throw new Error('Escribe tu correo y contraseña.');
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(this.formEmail.trim())) throw new Error('Escribe un correo electrónico válido.');
        await this.data.login(this.formEmail.trim(), this.formPassword); this.notice = `Hola, ${this.data.user?.name || 'bienvenido'}.`;
      }
      this.showAuth = false; this.section = 'inicio'; this.cdr.markForCheck();
    } catch (e) {
      this.fail(e);
      const message = e instanceof Error ? e.message.toLowerCase() : '';
      this.showResendConfirmation = this.authMode === 'login' && (message.includes('email not confirmed') || message.includes('email_not_confirmed'));
    } finally { this.busy = false; this.cdr.markForCheck(); }
  }
  async resendConfirmation(): Promise<void> {
    this.busy = true; this.error = ''; this.notice = '';
    try {
      if (!this.formEmail.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(this.formEmail.trim())) throw new Error('Escribe primero el correo con el que creaste la cuenta.');
      await this.data.resendConfirmation(this.formEmail.trim());
      this.notice = 'Solicitamos un nuevo enlace de confirmación. Revisa tu correo y usa el mensaje más reciente.';
      this.showResendConfirmation = false;
    } catch (e) { this.fail(e); } finally { this.busy = false; this.cdr.markForCheck(); }
  }
  async resetPassword(): Promise<void> { try { if (!this.formEmail) throw new Error('Escribe tu correo primero.'); await this.data.resetPassword(this.formEmail); this.notice = 'Enviamos el enlace de recuperación a tu correo.'; this.cdr.markForCheck(); } catch (e) { this.fail(e); } }
  async logout(): Promise<void> { try { this.closeChatSubscription(); await this.data.logout(); this.notice = 'Sesión cerrada.'; this.section = 'inicio'; this.cdr.markForCheck(); } catch (e) { this.fail(e); } }
  async saveObject(): Promise<void> {
    this.busy = true; this.error = '';
    try {
      if (!this.objectName.trim() || !this.objectCategory || (this.objectCategory === 'Otro' && !this.objectOtherCategory.trim()) || !this.objectDescription.trim() || (!this.editingObjectId && !this.objectPhoto)) throw new Error('Completa los campos y agrega una foto del objeto. Si elegiste “Otro”, escribe cuál.');
      if (this.objectCondition === 'Otro' && !this.objectOtherCondition.trim()) throw new Error('Especifica el otro estado del objeto.');
      const category = this.objectCategory === 'Otro' ? this.objectOtherCategory.trim() : this.objectCategory;
      const condition = this.objectCondition === 'Otro' ? this.objectOtherCondition.trim() : this.objectCondition;
      const input = { name: this.objectName.trim(), category, description: this.objectDescription.trim(), condition, imageFile: this.objectPhoto };
      if (this.editingObjectId) await this.data.updateObject(this.editingObjectId, input); else await this.data.addObject(input as typeof input & { imageFile: File });
      this.objectName = this.objectCategory = this.objectOtherCategory = this.objectDescription = ''; this.objectCondition = 'Dañado'; this.objectOtherCondition = ''; this.editingObjectId = null; this.clearObjectPhoto(); this.notice = 'Objeto guardado correctamente.'; this.go('objetos');
      this.cdr.markForCheck();
    } catch (e) { this.fail(e); } finally { this.busy = false; this.cdr.markForCheck(); }
  }
  chooseObjectPhoto(event: Event): void { const file = (event.target as HTMLInputElement).files?.[0]; if (!file) return; this.setPhoto(file, 'object'); }
  chooseDonationPhoto(event: Event): void { const file = (event.target as HTMLInputElement).files?.[0]; if (!file) return; this.setPhoto(file, 'donation'); }
  private setPhoto(file: File, kind: 'object' | 'donation'): void {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) { this.error = 'Selecciona una foto JPG, PNG o WebP.'; return; }
    if (file.size > 5 * 1024 * 1024) { this.error = 'La foto debe pesar 5 MB o menos.'; return; }
    this.error = '';
    const preview = URL.createObjectURL(file);
    if (kind === 'object') { if (this.objectPhotoPreview) URL.revokeObjectURL(this.objectPhotoPreview); this.objectPhoto = file; this.objectPhotoPreview = preview; }
    else { if (this.donationPhotoPreview) URL.revokeObjectURL(this.donationPhotoPreview); this.donationPhoto = file; this.donationPhotoPreview = preview; }
    this.cdr.markForCheck();
  }
  private clearObjectPhoto(): void { if (this.objectPhotoPreview) URL.revokeObjectURL(this.objectPhotoPreview); this.objectPhoto = null; this.objectPhotoPreview = ''; }
  editObject(item: ReusableObject): void {
    this.editingObjectId = item.id; this.objectName = item.name;
    const knownCategory = this.categories.includes(item.category); this.objectCategory = knownCategory ? item.category : 'Otro'; this.objectOtherCategory = knownCategory ? '' : item.category;
    this.objectDescription = item.description;
    const knownCondition = this.objectConditionOptions.includes(item.condition); this.objectCondition = knownCondition ? item.condition : 'Otro'; this.objectOtherCondition = knownCondition ? '' : item.condition;
    this.clearObjectPhoto(); this.objectPhotoPreview = item.image_url || ''; window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  cancelObjectEdit(): void { this.editingObjectId = null; this.objectName = this.objectCategory = this.objectOtherCategory = this.objectDescription = ''; this.objectCondition = 'Dañado'; this.objectOtherCondition = ''; this.clearObjectPhoto(); }
  private clearDonationPhoto(): void { if (this.donationPhotoPreview) URL.revokeObjectURL(this.donationPhotoPreview); this.donationPhoto = null; this.donationPhotoPreview = ''; }
  async removeObject(item: ReusableObject): Promise<void> { try { await this.data.deleteObject(item.id); this.notice = 'Objeto eliminado.'; this.cdr.markForCheck(); } catch (e) { this.fail(e); } }
  async createRepair(): Promise<void> { this.busy = true; this.error = ''; try { if (!this.repairObjectId || !this.repairDetails.trim()) throw new Error('Selecciona el objeto y describe lo que necesitas.'); await this.data.createRepair(this.repairObjectId, this.repairDetails.trim()); this.repairDetails = ''; this.notice = 'Solicitud enviada a técnicos.'; this.go('reparaciones'); this.cdr.markForCheck(); } catch (e) { this.fail(e); } finally { this.busy = false; this.cdr.markForCheck(); } }
  async saveDonation(): Promise<void> { this.busy = true; this.error = ''; try {
    if (!this.donationTitle.trim() || !this.donationCategory || (this.donationCategory === 'Otro' && !this.donationOtherCategory.trim()) || !this.donationDescription.trim() || (!this.editingDonationId && !this.donationPhoto)) throw new Error('Completa los campos y agrega una foto. Si elegiste “Otro”, escribe cuál.');
    if (this.donationCondition === 'Otro' && !this.donationOtherCondition.trim()) throw new Error('Especifica la otra condición del objeto.');
    const category = this.donationCategory === 'Otro' ? this.donationOtherCategory.trim() : this.donationCategory;
    const condition = this.donationCondition === 'Otro' ? this.donationOtherCondition.trim() : this.donationCondition;
    const input = { title: this.donationTitle.trim(), category, description: this.donationDescription.trim(), condition, imageFile: this.donationPhoto };
    if (this.editingDonationId) await this.data.updateDonation(this.editingDonationId, input); else await this.data.addDonation(input as typeof input & { imageFile: File });
    this.notice = this.editingDonationId ? 'Publicación actualizada.' : 'Donación y foto publicadas.'; this.editingDonationId = null; this.donationTitle = this.donationCategory = this.donationOtherCategory = this.donationDescription = ''; this.donationCondition = 'Usado, funciona'; this.donationOtherCondition = ''; this.clearDonationPhoto(); this.go('donaciones'); this.cdr.markForCheck();
  } catch (e) { this.fail(e); } finally { this.busy = false; this.cdr.markForCheck(); } }
  editDonation(item: Donation): void {
    this.editingDonationId = item.id; this.donationTitle = item.title;
    const knownCategory = this.categories.includes(item.category); this.donationCategory = knownCategory ? item.category : 'Otro'; this.donationOtherCategory = knownCategory ? '' : item.category;
    this.donationDescription = item.description;
    const knownCondition = this.donationConditionOptions.includes(item.condition); this.donationCondition = knownCondition ? item.condition : 'Otro'; this.donationOtherCondition = knownCondition ? '' : item.condition;
    this.clearDonationPhoto(); this.donationPhotoPreview = item.image_url || ''; window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  cancelDonationEdit(): void { this.editingDonationId = null; this.donationTitle = this.donationCategory = this.donationOtherCategory = this.donationDescription = ''; this.donationCondition = 'Usado, funciona'; this.donationOtherCondition = ''; this.clearDonationPhoto(); }
  async removeDonation(item: Donation): Promise<void> { try { await this.data.deleteDonation(item.id); this.notice = 'Publicación eliminada.'; this.cdr.markForCheck(); } catch (e) { this.fail(e); } }
  async requestDonation(item: Donation): Promise<void> { try { await this.data.requestDonation(item.id); this.notice = 'Solicitud enviada al propietario.'; this.cdr.markForCheck(); } catch (e) { this.fail(e); } }
  async updateDonationRequest(id: string, status: 'aceptada' | 'rechazada' | 'entregada'): Promise<void> { try { await this.data.setDonationRequestStatus(id, status); this.notice = status === 'aceptada' ? 'Solicitud de donación aceptada. Abre el chat para coordinar la entrega.' : status === 'entregada' ? 'Entrega confirmada.' : 'Solicitud de donación rechazada.'; this.cdr.markForCheck(); if (status === 'aceptada') await this.openChatForDonation(id); } catch (e) { this.fail(e); } }
  async setStatus(item: RepairRequest, status: string): Promise<void> { try { await this.data.setRepairStatus(item.id, status); this.notice = 'Estado actualizado.'; this.cdr.markForCheck(); } catch (e) { this.fail(e); } }
  async acceptQuote(item: RepairQuote): Promise<void> { try { await this.data.acceptQuote(item); this.notice = 'Presupuesto aceptado. La solicitud pasó a aprobada.'; this.cdr.markForCheck(); } catch (e) { this.fail(e); } }
  quotesFor(requestId: string): RepairQuote[] { return this.data.quotes.filter(q => q.request_id === requestId); }
  donationRequestsFor(donationId: string) { return this.data.donationRequests.filter(request => request.donation_id === donationId); }
  setQuoteTarget(item: RepairRequest): void {
    this.quoteRequestId = item.id;
    this.quoteAmount = '';
    this.quoteMessage = '';
    requestAnimationFrame(() => document.getElementById('quote-form')?.scrollIntoView({ behavior: 'smooth', block: 'center' }));
  }
  async submitQuote(): Promise<void> { try { const amount = Number(this.quoteAmount); if (!this.quoteRequestId || !Number.isFinite(amount) || amount <= 0 || !this.quoteMessage.trim()) throw new Error('Indica un precio mayor que cero y los detalles del presupuesto.'); await this.data.addQuote(this.quoteRequestId, amount, this.quoteMessage.trim()); this.notice = 'Presupuesto enviado.'; this.quoteRequestId = ''; this.cdr.markForCheck(); } catch (e) { this.fail(e); } }
  async applyAsTechnician(): Promise<void> {
    try {
      if (this.technicianBio.trim().length < 10 || this.technicianSpecialties.length === 0 || (this.isOtherSpecialtySelected && this.technicianOtherSpecialty.trim().length < 2) || this.technicianArea.trim().length < 2 || this.technicianPhone.trim().length < 7) throw new Error('Completa experiencia, especialidad, zona y teléfono. Si elegiste “Otro”, escribe tu especialidad.');
      const specialties = this.technicianSpecialties.filter(specialty => specialty !== 'Otro');
      if (this.isOtherSpecialtySelected) specialties.push(this.technicianOtherSpecialty.trim());
      await this.data.applyAsTechnician({ bio: this.technicianBio, specialties, serviceArea: this.technicianArea, phone: this.technicianPhone });
      this.notice = 'Solicitud enviada. La administración revisará tu perfil antes de activar el panel técnico.';
      this.technicianBio = this.technicianOtherSpecialty = this.technicianArea = this.technicianPhone = ''; this.technicianSpecialties = [];
    } catch (e) { this.fail(e); } finally { this.cdr.markForCheck(); }
  }
  async reviewApplication(id: string, approve: boolean): Promise<void> { try { await this.data.reviewTechnicianApplication(id, approve); this.notice = approve ? 'Técnico aprobado y perfil habilitado.' : 'Solicitud rechazada; el solicitante recibirá una notificación.'; } catch (e) { this.fail(e); } finally { this.cdr.markForCheck(); } }
  async submitReview(item: RepairRequest): Promise<void> { try { if (!item.technician_id) throw new Error('Esta reparación no tiene técnico asignado.'); await this.data.submitReview(item.id, item.technician_id, this.reviewRating, this.reviewComment); this.reviewRequestId = ''; this.reviewComment = ''; this.notice = 'Gracias. Tu valoración quedó registrada.'; } catch (e) { this.fail(e); } finally { this.cdr.markForCheck(); } }
  async markNotificationRead(id: string): Promise<void> { try { await this.data.markNotificationRead(id); } catch (e) { this.fail(e); } }
  async openChatInbox(): Promise<void> {
    this.section = 'chat'; this.notice = ''; this.error = ''; this.chatLoading = true;
    try {
      await this.data.loadChatConversations();
      const active = this.data.chatConversations.find(item => item.id === this.activeChatConversationId) || this.data.chatConversations[0];
      if (active) await this.activateChat(active.id);
      else { this.activeChatConversationId = null; this.data.chatMessages = []; this.closeChatSubscription(); }
    } catch (e) { this.fail(e); } finally { this.chatLoading = false; this.cdr.markForCheck(); }
  }
  async openChatWithTechnician(technician: TechnicianProfile): Promise<void> {
    this.chatLoading = true; this.error = ''; this.notice = '';
    try {
      const conversationId = await this.data.startChatWithTechnician(technician.id);
      this.section = 'chat';
      await this.activateChat(conversationId);
    } catch (e) { this.fail(e); } finally { this.chatLoading = false; this.cdr.markForCheck(); }
  }
  async openChatForDonation(donationRequestId: string): Promise<void> {
    this.chatLoading = true; this.error = ''; this.notice = '';
    try {
      const conversationId = await this.data.startDonationConversation(donationRequestId);
      this.section = 'chat';
      await this.activateChat(conversationId);
    } catch (e) { this.fail(e); } finally { this.chatLoading = false; this.cdr.markForCheck(); }
  }
  async selectChatConversation(conversation: ChatConversation): Promise<void> {
    this.chatLoading = true;
    try { await this.activateChat(conversation.id); } catch (e) { this.fail(e); } finally { this.chatLoading = false; this.cdr.markForCheck(); }
  }
  async sendChatMessage(): Promise<void> {
    const conversationId = this.activeChatConversationId;
    if (!conversationId || !this.chatDraft.trim()) return;
    this.chatSending = true;
    try { await this.data.sendChatMessage(conversationId, this.chatDraft); this.chatDraft = ''; }
    catch (e) { this.fail(e); } finally { this.chatSending = false; this.cdr.markForCheck(); }
  }
  private async activateChat(conversationId: string): Promise<void> {
    this.closeChatSubscription();
    this.activeChatConversationId = conversationId;
    this.chatDraft = '';
    await this.data.loadChatMessages(conversationId);
    this.stopChatSubscription = this.data.subscribeToChat(conversationId, () => { void this.refreshActiveChat(conversationId); });
  }
  private async refreshActiveChat(conversationId: string): Promise<void> {
    if (this.activeChatConversationId !== conversationId) return;
    try { await Promise.all([this.data.loadChatMessages(conversationId), this.data.loadChatConversations(), this.data.refreshNotifications()]); }
    catch (e) { this.fail(e); }
    this.cdr.markForCheck();
  }
  private closeChatSubscription(): void { this.stopChatSubscription?.(); this.stopChatSubscription = null; }
  chatPeerName(conversationId: string): string { return this.data.chatConversations.find(item => item.id === conversationId)?.other_name || 'Conversación'; }
  chatContext(conversationId: string): string { return this.data.chatConversations.find(item => item.id === conversationId)?.context_title || 'Conversación privada'; }
  hasReviewed(id: string): boolean { return this.data.reviews.some(r => r.request_id === id && r.reviewer_id === this.data.user?.id); }
  orient(item: ReusableObject): void {
    this.selectedObject = item;
    const text = `${item.name} ${item.category} ${item.description}`.toLowerCase();
    if (/bater[ií]a|carga|no prende|no quiere prender|no enciende|no arranca|apag|no funciona/.test(text)) {
      this.orientationText = 'Por la descripción, podría tratarse de un problema de alimentación, cargador o batería. Evita abrir el equipo. Si se calienta, huele a quemado o tiene cables dañados, deja de usarlo y contacta a un técnico.';
    } else if (/pantalla|vidrio|display|golpe/.test(text)) {
      this.orientationText = 'La descripción menciona pantalla o golpe; podría haber daño en la pantalla, carcasa o conexiones internas. Evita presionarlo y pide una revisión y presupuesto antes de repararlo.';
    } else if (/ruido|vibra|motor|lavadora/.test(text)) {
      this.orientationText = 'El ruido o la vibración podrían deberse a una obstrucción, desgaste o una pieza suelta. Desconecta el equipo antes de moverlo y solicita una revisión técnica.';
    } else {
      this.orientationText = 'La descripción por sí sola no permite identificar la causa. Anota cuándo ocurre el problema, evita desmontar el objeto y solicita una revisión de un técnico.';
    }
    this.notice = ''; this.cdr.markForCheck();
  }
  closeOrientation(): void { this.selectedObject = null; this.orientationText = ''; this.cdr.markForCheck(); }
  repairSelectedObject(): void {
    if (!this.selectedObject) return;
    this.repairObjectId = this.selectedObject.id;
    this.closeOrientation();
    this.go('tecnicos');
  }
  get mineObjects(): ReusableObject[] { return this.data.objects.filter(x => x.owner_id === this.data.user?.id); }
  get mineRequests(): RepairRequest[] { return this.data.requests.filter(x => x.owner_id === this.data.user?.id); }
  get openRequests(): RepairRequest[] { return this.data.requests.filter(x => (x.status === 'solicitada' || x.status === 'en revisión' || x.status === 'presupuestada') && (this.data.user?.role !== 'technician' || !this.data.quotes.some(q => q.request_id === x.id && q.technician_id === this.data.user?.id))); }
  get assignedRequests(): RepairRequest[] { return this.data.requests.filter(x => x.technician_id === this.data.user?.id); }
  get reviewableRequests(): RepairRequest[] { return this.mineRequests.filter(x => x.status === 'completada' && !!x.technician_id && !this.hasReviewed(x.id)); }
  get pendingApplications() { return this.data.technicianApplications.filter(a => a.status === 'pendiente'); }
  get unreadNotifications(): number { return this.data.notifications.filter(n => !n.read_at).length; }
  get technicianReviewNote(): string { return this.data.myTechnicianApplication?.review_note || 'Puedes corregir tus datos y volver a enviarla.'; }
  technicianRating(id: string): string {
    const ratings = this.data.reviews.filter(r => r.technician_id === id).map(r => r.rating);
    return ratings.length ? (ratings.reduce((a, b) => a + b, 0) / ratings.length).toFixed(1) : '—';
  }
  technicianName(id: string): string { return this.data.technicians.find(t => t.id === id)?.full_name || 'Técnico'; }
  profileName(id: string): string { return this.data.technicianApplications.find(a => a.user_id === id)?.applicant_name || 'Solicitante'; }
  private fail(e: unknown): void {
    if (e instanceof DOMException && (e.name === 'TimeoutError' || e.name === 'AbortError')) {
      this.error = 'Supabase tardó demasiado en responder. Revisa tu conexión, la URL y la clave publishable; inténtalo de nuevo.';
    } else if (e instanceof TypeError && /fetch|network/i.test(e.message)) {
      this.error = 'No se pudo conectar con Supabase. Revisa tu conexión y la URL del proyecto.';
    } else {
      const message = typeof e === 'object' && e !== null && 'message' in e && typeof e.message === 'string'
        ? e.message
        : 'Ocurrió un error. Inténtalo de nuevo.';
      this.error = e instanceof Error ? e.message : message;
    }
    this.cdr.markForCheck();
  }
}
