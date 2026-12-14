import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { GuidesView } from './components/guides-view';
import { OperationsView } from './components/operations-view';
import { SosTriageView } from './components/sos-triage-view';
import { SuppliesHelplinesView } from './components/supplies-helplines-view';
import type { HazardType, SosChannel, SosSeverity } from './models/relief.models';
import { ReliefHub, UNICEF_G20_DRR_GUIDE_URL } from './services/relief-hub';

type WorkspaceTab = 'operations' | 'sos' | 'supplies' | 'guides';

interface NavItem {
  readonly id: WorkspaceTab;
  readonly label: string;
  readonly icon: string;
}

@Component({
  selector: 'app-root',
  imports: [
    ReactiveFormsModule,
    MatIconModule,
    OperationsView,
    SosTriageView,
    SuppliesHelplinesView,
    GuidesView,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App implements OnInit {
  readonly hub = inject(ReliefHub);
  private readonly fb = inject(FormBuilder);

  readonly unicefGuideUrl = UNICEF_G20_DRR_GUIDE_URL;
  readonly activeTab = signal<WorkspaceTab>('operations');
  readonly mobileNavOpen = signal<boolean>(false);
  readonly sosModalOpen = signal<boolean>(false);
  readonly submittingSos = signal<boolean>(false);

  readonly navItems: readonly NavItem[] = [
    { id: 'operations', label: 'Live Operations', icon: 'map' },
    { id: 'sos', label: 'SOS Triage', icon: 'emergency' },
    { id: 'supplies', label: 'Supplies & Helplines', icon: 'inventory_2' },
    { id: 'guides', label: 'Survival Guides', icon: 'menu_book' },
  ];

  readonly activeTabLabel = computed(() => {
    const found = this.navItems.find((n) => n.id === this.activeTab());
    return found?.label ?? 'Live Operations';
  });

  readonly sosForm = this.fb.nonNullable.group({
    callerName: ['', [Validators.required, Validators.minLength(2)]],
    contactPhone: ['', [Validators.required, Validators.minLength(4)]],
    sourceChannel: ['SMS_WEBHOOK' as SosChannel, [Validators.required]],
    hazardType: ['FLOOD' as HazardType, [Validators.required]],
    severity: ['CRITICAL' as SosSeverity, [Validators.required]],
    peopleCount: [3, [Validators.required, Validators.min(1), Validators.max(100)]],
    childrenCount: [1, [Validators.required, Validators.min(0), Validators.max(100)]],
    unaccompaniedMinor: [false],
    accessibilityNeeds: ['Standard intake'],
    latitude: [37.768, [Validators.required]],
    longitude: [-122.265, [Validators.required]],
    locationNote: ['', [Validators.required, Validators.minLength(4)]],
    triageNotes: ['', [Validators.required, Validators.minLength(4)]],
  });

  ngOnInit(): void {
    void this.hub.loadOverview();
  }

  selectTab(tab: WorkspaceTab): void {
    this.activeTab.set(tab);
    this.mobileNavOpen.set(false);
  }

  openSosDialog(): void {
    this.sosModalOpen.set(true);
  }

  closeSosDialog(): void {
    this.sosModalOpen.set(false);
  }

  async submitSos(): Promise<void> {
    if (this.sosForm.invalid) return;
    this.submittingSos.set(true);
    const ok = await this.hub.createSosTicket(this.sosForm.getRawValue());
    this.submittingSos.set(false);
    if (ok) {
      this.sosModalOpen.set(false);
      this.activeTab.set('sos');
      this.sosForm.reset({
        callerName: '',
        contactPhone: '',
        sourceChannel: 'SMS_WEBHOOK',
        hazardType: 'FLOOD',
        severity: 'CRITICAL',
        peopleCount: 3,
        childrenCount: 1,
        unaccompaniedMinor: false,
        accessibilityNeeds: 'Standard intake',
        latitude: 37.768,
        longitude: -122.265,
        locationNote: '',
        triageNotes: '',
      });
    }
  }
}
