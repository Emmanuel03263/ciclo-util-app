import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { IonicModule } from '@ionic/angular';
import { CicloDataService } from '../core/ciclo-data.service';
import { Donation, RepairRequest, ReusableObject } from '../core/models';

type Section = 'inicio' | 'objetos' | 'tecnicos' | 'reparaciones' | 'donaciones' | 'perfil' | 'admin';
@Component({ selector: 'app-home', templateUrl: './home.page.html', styleUrls: ['./home.page.scss'], imports: [CommonModule, FormsModule, IonicModule] })
export class HomePage implements OnInit {
  section: Section = 'inicio';
  authMode: 'login' | 'register' = 'login';
  showAuth = false;
  busy = false;
  notice = '';
  error = '';
  formName = ''; formEmail = ''; formPassword = '';
  objectName = ''; objectCategory = ''; objectDescription = ''; objectCondition = 'Dañado';
  repairObjectId = ''; repairDetails = '';
  donationTitle = ''; donationCategory = ''; donationDescription = ''; donationCondition = 'Usado, funciona';
  quoteRequestId = ''; quoteAmount = ''; quoteMessage = '';
  selectedObject: ReusableObject | null = null;
  selectedDonation: Donation | null = null;
  diagnosis = '';
  readonly categories = ['Computadora', 'Celular', 'Electrodoméstico', 'Mueble', 'Ropa', 'Otro'];
  get todayLabel(): string { return new Intl.DateTimeFormat('es-DO', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date()).toUpperCase(); }
  constructor(public data: CicloDataService) {}
  async ngOnInit(): Promise<void> { try { await this.data.restoreSession(); } catch (e) { this.fail(e); } }
  go(section: Section): void { this.section = section; this.notice = ''; this.error = ''; }
  openAuth(mode: 'login' | 'register'): void { this.authMode = mode; this.showAuth = true; this.error = ''; }
  async submitAuth(): Promise<void> {
    this.busy = true; this.error = '';
    try {
      if (this.authMode === 'register') {
        if (!this.formName.trim() || !this.formEmail.trim() || this.formPassword.length < 8) throw new Error('Completa nombre, correo y contraseña de 8 caracteres como mínimo.');
        await this.data.register(this.formName.trim(), this.formEmail.trim(), this.formPassword);
        this.notice = this.data.onlineBackend && !this.data.user ? 'Revisa tu correo para confirmar la cuenta y luego inicia sesión.' : 'Cuenta creada. ¡Bienvenido a Ciclo Útil!';
      } else {
        if (!this.formEmail.trim() || !this.formPassword) throw new Error('Escribe tu correo y contraseña.');
        await this.data.login(this.formEmail.trim(), this.formPassword); this.notice = `Hola, ${this.data.user?.name || 'bienvenido'}.`;
      }
      this.showAuth = false; this.go('inicio');
    } catch (e) { this.fail(e); } finally { this.busy = false; }
  }
  async resetPassword(): Promise<void> { try { if (!this.formEmail) throw new Error('Escribe tu correo primero.'); await this.data.resetPassword(this.formEmail); this.notice = 'Enviamos el enlace de recuperación a tu correo.'; } catch (e) { this.fail(e); } }
  async logout(): Promise<void> { try { await this.data.logout(); this.notice = 'Sesión cerrada.'; this.section = 'inicio'; } catch (e) { this.fail(e); } }
  async saveObject(): Promise<void> {
    try { if (!this.objectName.trim() || !this.objectCategory || !this.objectDescription.trim()) throw new Error('Completa nombre, categoría y descripción del problema.');
      await this.data.addObject({ name: this.objectName.trim(), category: this.objectCategory, description: this.objectDescription.trim(), condition: this.objectCondition });
      this.objectName = this.objectCategory = this.objectDescription = ''; this.objectCondition = 'Dañado'; this.notice = 'Objeto registrado.'; this.go('objetos');
    } catch (e) { this.fail(e); }
  }
  async removeObject(item: ReusableObject): Promise<void> { try { await this.data.deleteObject(item.id); this.notice = 'Objeto eliminado.'; } catch (e) { this.fail(e); } }
  async createRepair(): Promise<void> { try { if (!this.repairObjectId || !this.repairDetails.trim()) throw new Error('Selecciona el objeto y describe lo que necesitas.'); await this.data.createRepair(this.repairObjectId, this.repairDetails.trim()); this.repairDetails = ''; this.notice = 'Solicitud enviada a técnicos.'; this.go('reparaciones'); } catch (e) { this.fail(e); } }
  async saveDonation(): Promise<void> { try { if (!this.donationTitle.trim() || !this.donationCategory || !this.donationDescription.trim()) throw new Error('Completa título, categoría y descripción.'); await this.data.addDonation({ title: this.donationTitle.trim(), category: this.donationCategory, description: this.donationDescription.trim(), condition: this.donationCondition }); this.notice = 'Publicación creada.'; this.donationTitle = this.donationCategory = this.donationDescription = ''; this.go('donaciones'); } catch (e) { this.fail(e); } }
  async requestDonation(item: Donation): Promise<void> { try { await this.data.requestDonation(item.id); this.notice = 'Solicitud enviada al propietario.'; } catch (e) { this.fail(e); } }
  async setStatus(item: RepairRequest, status: string): Promise<void> { try { await this.data.setRepairStatus(item.id, status); this.notice = 'Estado actualizado.'; } catch (e) { this.fail(e); } }
  setQuoteTarget(item: RepairRequest): void { this.quoteRequestId = item.id; this.quoteAmount = ''; this.quoteMessage = ''; }
  async submitQuote(): Promise<void> { try { const amount = Number(this.quoteAmount); if (!this.quoteRequestId || !Number.isFinite(amount) || amount <= 0 || !this.quoteMessage.trim()) throw new Error('Indica un precio mayor que cero y los detalles del presupuesto.'); await this.data.addQuote(this.quoteRequestId, amount, this.quoteMessage.trim()); this.notice = 'Presupuesto enviado.'; this.quoteRequestId = ''; } catch (e) { this.fail(e); } }
  orient(item: ReusableObject): void { this.selectedObject = item; const text = `${item.name} ${item.category} ${item.description}`.toLowerCase();
    if (/bater[ií]a|carga|no prende|no enciende|apag/.test(text)) this.diagnosis = 'Podría relacionarse con batería, cargador o alimentación eléctrica. No lo abras si está conectado o caliente. Solicita revisión técnica para confirmar.';
    else if (/pantalla|vidrio|display|golpe/.test(text)) this.diagnosis = 'Podría haber daño en pantalla, conector o carcasa. Evita presionarlo y pide una evaluación y presupuesto antes de repararlo.';
    else if (/ruido|vibra|motor|lavadora/.test(text)) this.diagnosis = 'Podría haber desgaste, obstrucción o una pieza suelta. Desconéctalo antes de moverlo y solicita revisión técnica.';
    else this.diagnosis = 'Con la información disponible no se puede confirmar una causa. Un técnico debe revisar el objeto y emitir un diagnóstico.';
  }
  get mineObjects(): ReusableObject[] { return this.data.objects.filter(x => x.owner_id === this.data.user?.id); }
  get mineRequests(): RepairRequest[] { return this.data.requests.filter(x => x.owner_id === this.data.user?.id); }
  get openRequests(): RepairRequest[] { return this.data.requests.filter(x => x.status === 'solicitada' || x.status === 'en revisión'); }
  private fail(e: unknown): void { this.error = e instanceof Error ? e.message : 'Ocurrió un error. Inténtalo de nuevo.'; }
}
