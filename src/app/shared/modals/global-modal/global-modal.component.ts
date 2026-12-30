import { Component, Input } from '@angular/core';
import { ModalController } from '@ionic/angular';
import { HapticService } from '../../../core/services/haptic.service';

@Component({
  selector: 'app-global-modal',
  templateUrl: './global-modal.component.html',
  standalone: false
})
export class GlobalModalComponent {
  @Input() title?: string;
  @Input() message: string = 'Are you sure?';
  @Input() confirmText: string = 'Yes';
  @Input() cancelText: string = 'No';
  @Input() danger: boolean = false;
  @Input() icon?: string;

  constructor(
    private modalCtrl: ModalController,
    private haptics: HapticService
  ) { }

  dismiss(result: boolean) {
    if (result && this.danger) {
      void this.haptics.medium();
    } else {
      void this.haptics.softTap();
    }
    this.modalCtrl.dismiss(result);
  }
}
