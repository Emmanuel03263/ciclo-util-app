import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { IonContent } from '@ionic/angular';
import { CicloDataService } from '../core/ciclo-data.service';
import { Donation, RepairQuote, RepairRequest, ReusableObject } from '../core/models';

type Section = 'inicio' | 'objetos' | 'tecnicos' | 'reparaciones' | 'donaciones' | 'perfil' | 'admin';
@Component({ selector: 'app-home', templateUrl: './home.page.html', styleUrls: ['./home.page.scss'], imports: [CommonModule, FormsModule, IonContent] })
export class HomePage implements OnInit {
  section: Section = 'inicio';
  authMode: 'login' | 'register' = 'login';
  showAuth = false;
  showResendConfirmation = false;
  busy = false;
  notice = '';
  error = '';
  formName = ''; formEmail = ''; formPassword = '';
  objectName = ''; objectCategory = ''; objectDescription = ''; objectCondition = 'Dañado';
  objectPhoto: File | null = null; objectPhotoPreview = '';
  repairObjectId = ''; repairDetails = '';
  donationTitle = ''; donationCategory = ''; donationDescription = ''; donationCondition = 'Usado, funciona';
  donationPhoto: File | null = null; donationPhotoPreview = '';
  quoteRequestId = ''; quoteAmount = ''; quoteMessage = '';
  selectedObject: ReusableObject | null = null;
  selectedDonation: Donation | null = null;
  diagnosis = '';
  readonly categories = ['Computadora', 'Celular', 'Electrodoméstico', 'Mueble', 'Ropa', 'Otro'];
  get todayLabel(): string { return new Intl.DateTimeFormat('es-DO', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date()).toUpperCase(); }
  constructor(public data: CicloDataService, private cdr: ChangeDetectorRef) {}
  async ngOnInit(): Promise<void> { try { await this.data.restoreSession(); } catch (e) { this.fail(e); } }
  go(section: Section): void { this.section = section; this.notice = ''; this.error = ''; }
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
  async logout(): Promise<void> { try { await this.data.logout(); this.notice = 'Sesión cerrada.'; this.section = 'inicio'; this.cdr.markForCheck(); } catch (e) { this.fail(e); } }
  async saveObject(): Promise<void> {
    this.busy = true; this.error = '';
    try { if (!this.objectName.trim() || !this.objectCategory || !this.objectDescription.trim() || !this.objectPhoto) throw new Error('Completa los campos y agrega una foto del objeto.');
      await this.data.addObject({ name: this.objectName.trim(), category: this.objectCategory, description: this.objectDescription.trim(), condition: this.objectCondition, imageFile: this.objectPhoto });
      this.objectName = this.objectCategory = this.objectDescription = ''; this.objectCondition = 'Dañado'; this.clearObjectPhoto(); this.notice = 'Objeto y foto guardados.'; this.go('objetos');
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
  private clearDonationPhoto(): void { if (this.donationPhotoPreview) URL.revokeObjectURL(this.donationPhotoPreview); this.donationPhoto = null; this.donationPhotoPreview = ''; }
  async removeObject(item: ReusableObject): Promise<void> { try { await this.data.deleteObject(item.id); this.notice = 'Objeto eliminado.'; this.cdr.markForCheck(); } catch (e) { this.fail(e); } }
  async createRepair(): Promise<void> { this.busy = true; this.error = ''; try { if (!this.repairObjectId || !this.repairDetails.trim()) throw new Error('Selecciona el objeto y describe lo que necesitas.'); await this.data.createRepair(this.repairObjectId, this.repairDetails.trim()); this.repairDetails = ''; this.notice = 'Solicitud enviada a técnicos.'; this.go('reparaciones'); this.cdr.markForCheck(); } catch (e) { this.fail(e); } finally { this.busy = false; this.cdr.markForCheck(); } }
  async saveDonation(): Promise<void> { this.busy = true; this.error = ''; try { if (!this.donationTitle.trim() || !this.donationCategory || !this.donationDescription.trim() || !this.donationPhoto) throw new Error('Completa los campos y agrega una foto del objeto.'); await this.data.addDonation({ title: this.donationTitle.trim(), category: this.donationCategory, description: this.donationDescription.trim(), condition: this.donationCondition, imageFile: this.donationPhoto }); this.notice = 'Donación y foto publicadas.'; this.donationTitle = this.donationCategory = this.donationDescription = ''; this.clearDonationPhoto(); this.go('donaciones'); this.cdr.markForCheck(); } catch (e) { this.fail(e); } finally { this.busy = false; this.cdr.markForCheck(); } }
  async requestDonation(item: Donation): Promise<void> { try { await this.data.requestDonation(item.id); this.notice = 'Solicitud enviada al propietario.'; this.cdr.markForCheck(); } catch (e) { this.fail(e); } }
  async updateDonationRequest(id: string, status: 'aceptada' | 'rechazada'): Promise<void> { try { await this.data.setDonationRequestStatus(id, status); this.notice = status === 'aceptada' ? 'Solicitud de donación aceptada.' : 'Solicitud de donación rechazada.'; this.cdr.markForCheck(); } catch (e) { this.fail(e); } }
  async setStatus(item: RepairRequest, status: string): Promise<void> { try { await this.data.setRepairStatus(item.id, status); this.notice = 'Estado actualizado.'; this.cdr.markForCheck(); } catch (e) { this.fail(e); } }
  async acceptQuote(item: RepairQuote): Promise<void> { try { await this.data.acceptQuote(item); this.notice = 'Presupuesto aceptado. La solicitud pasó a aprobada.'; this.cdr.markForCheck(); } catch (e) { this.fail(e); } }
  quotesFor(requestId: string): RepairQuote[] { return this.data.quotes.filter(q => q.request_id === requestId); }
  donationRequestsFor(donationId: string) { return this.data.donationRequests.filter(request => request.donation_id === donationId); }
  setQuoteTarget(item: RepairRequest): void { this.quoteRequestId = item.id; this.quoteAmount = ''; this.quoteMessage = ''; }
  async submitQuote(): Promise<void> { try { const amount = Number(this.quoteAmount); if (!this.quoteRequestId || !Number.isFinite(amount) || amount <= 0 || !this.quoteMessage.trim()) throw new Error('Indica un precio mayor que cero y los detalles del presupuesto.'); await this.data.addQuote(this.quoteRequestId, amount, this.quoteMessage.trim()); this.notice = 'Presupuesto enviado.'; this.quoteRequestId = ''; this.cdr.markForCheck(); } catch (e) { this.fail(e); } }
  orient(item: ReusableObject): void { this.selectedObject = item; const text = `${item.name} ${item.category} ${item.description}`.toLowerCase();
    if (/bater[ií]a|carga|no prende|no quiere prender|no enciende|no arranca|apag|no funciona/.test(text)) this.diagnosis = 'Podría relacionarse con batería, cargador, conexión o alimentación eléctrica. Desconéctalo si se calienta, huele a quemado o tiene cables dañados. Un técnico debe revisarlo para confirmar la causa.';
    else if (/pantalla|vidrio|display|golpe/.test(text)) this.diagnosis = 'Podría haber daño en pantalla, conector o carcasa. Evita presionarlo y pide una evaluación y presupuesto antes de repararlo.';
    else if (/ruido|vibra|motor|lavadora/.test(text)) this.diagnosis = 'Podría haber desgaste, obstrucción o una pieza suelta. Desconéctalo antes de moverlo y solicita revisión técnica.';
    else this.diagnosis = 'Con la información disponible no se puede confirmar una causa. Un técnico debe revisar el objeto y emitir un diagnóstico.';
    this.notice = ''; this.cdr.markForCheck();
  }
  closeOrientation(): void { this.selectedObject = null; this.cdr.markForCheck(); }
  repairSelectedObject(): void {
    if (!this.selectedObject) return;
    this.repairObjectId = this.selectedObject.id;
    this.closeOrientation();
    this.go('tecnicos');
  }
  get mineObjects(): ReusableObject[] { return this.data.objects.filter(x => x.owner_id === this.data.user?.id); }
  get mineRequests(): RepairRequest[] { return this.data.requests.filter(x => x.owner_id === this.data.user?.id); }
  get openRequests(): RepairRequest[] { return this.data.requests.filter(x => x.status === 'solicitada' || x.status === 'en revisión'); }
  private fail(e: unknown): void {
    if (e instanceof DOMException && (e.name === 'TimeoutError' || e.name === 'AbortError')) {
      this.error = 'Supabase tardó demasiado en responder. Revisa tu conexión, la URL y la clave publishable; inténtalo de nuevo.';
    } else if (e instanceof TypeError && /fetch|network/i.test(e.message)) {
      this.error = 'No se pudo conectar con Supabase. Revisa tu conexión y la URL del proyecto.';
    } else {
      this.error = e instanceof Error ? e.message : 'Ocurrió un error. Inténtalo de nuevo.';
    }
    this.cdr.markForCheck();
  }
}
