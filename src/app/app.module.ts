import { NgModule, isDevMode } from '@angular/core';
import { BrowserModule } from '@angular/platform-browser';
import { RouteReuseStrategy } from '@angular/router';
import { IonicModule, IonicRouteStrategy } from '@ionic/angular';
import { HttpClientModule, HTTP_INTERCEPTORS } from '@angular/common/http';
import { AppComponent } from './app.component';
import { AppRoutingModule } from './app-routing.module';
import {
  softFadeSlideAnimation,
  softModalEnterAnimation,
  softModalLeaveAnimation
} from './core/utils/animations';
import { AddExpenseModalComponent } from './add-expense/add-expense.component';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { CalendarPopoverComponent } from './calendar-popover/calendar-popover.component';
import { AuthInterceptor } from './core/interceptors/auth-interceptor'; // Import the interceptor
import { NgApexchartsModule } from 'ng-apexcharts';
import { EditExpenseModal } from './shared/modals/edit-expense-modal/edit-expense-modal.component';
import { NotificationListModal } from './shared/modals/notification-list-modal/notification-list-modal.component';
import { SettleExpenseModalComponent } from './shared/modals/settle-expense-modal/settle-expense-modal.component';
import { ServiceWorkerModule } from '@angular/service-worker';
import { AddMemberModalComponent } from './shared/modals/add-member-modal/add-member-modal.component';
import { RemoveMemberModalComponent } from './shared/modals/remove-member-modal/remove-member-modal.component';
import { PrivacyModalComponent } from './shared/modals/privacy-modal/privacy-modal.component';
import { HelpSupportModalComponent } from './shared/modals/help-support-modal/help-support-modal.component';
import { EditProfileModalComponent } from './shared/modals/edit-profile-modal/edit-profile-modal.component';
import { ChangePasswordModalComponent } from './shared/modals/change-password-modal/change-password-modal.component';
import { RoomActionsModalComponent } from './shared/modals/room-actions-modal/room-actions-modal.component';

@NgModule({
  declarations: [
    AppComponent, 
    AddExpenseModalComponent, 
    CalendarPopoverComponent, 
    EditExpenseModal, 
    NotificationListModal, 
    SettleExpenseModalComponent, 
    AddMemberModalComponent,
    RemoveMemberModalComponent,
    PrivacyModalComponent,
    HelpSupportModalComponent,
    EditProfileModalComponent,
    ChangePasswordModalComponent,
    RoomActionsModalComponent
  ],
  imports: [
    BrowserModule,
    IonicModule.forRoot({
      animated: true,
      navAnimation: softFadeSlideAnimation,
      modalEnter: softModalEnterAnimation,
      modalLeave: softModalLeaveAnimation
    }),
    AppRoutingModule,
    FormsModule,
    HttpClientModule,
    ReactiveFormsModule,
    NgApexchartsModule,
    ServiceWorkerModule.register('ngsw-worker.js', {
      enabled: !isDevMode(),
      registrationStrategy: 'registerImmediately'
    })
  ],
  providers: [
    { provide: RouteReuseStrategy, useClass: IonicRouteStrategy },
    { provide: HTTP_INTERCEPTORS, useClass: AuthInterceptor, multi: true } // Register the interceptor
  ],
  bootstrap: [AppComponent],
})
export class AppModule { }