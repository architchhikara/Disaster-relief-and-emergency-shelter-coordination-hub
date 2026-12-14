export type HazardType =
  | 'FLOOD'
  | 'EARTHQUAKE'
  | 'HEATWAVE'
  | 'LANDSLIDE'
  | 'DROUGHT'
  | 'MEDICAL';

export type ShelterStatus = 'OPEN' | 'NEAR_CAPACITY' | 'FULL' | 'STANDBY';
export type SosSeverity = 'CRITICAL' | 'URGENT' | 'STANDARD';
export type SosStatus = 'PENDING' | 'DISPATCHED' | 'RESOLVED';
export type SosChannel = 'SMS_WEBHOOK' | 'MOBILE_APP' | 'FIELD_RADIO';
export type SupplyCategory =
  | 'WATER'
  | 'WASH_HYGIENE'
  | 'FOOD'
  | 'MEDICAL'
  | 'CHILD_PROTECTION'
  | 'POWER'
  | 'SHELTER_GEAR';

/**
 * Child and Adolescent-Centered Disaster Response safeguards aligned with
 * UNICEF Brazil & G20 DRR Working Group (GTRRD) emergency shelter guidelines.
 */
export interface ShelterSafeguards {
  childFriendlySpace: boolean;
  mhpssSupport: boolean;
  genderSafeWash: boolean;
  disabilityInclusive: boolean;
  familyUnityZones: boolean;
  schoolContinuityKit: boolean;
}

export interface Shelter {
  id: string;
  code: string;
  name: string;
  district: string;
  address: string;
  latitude: number;
  longitude: number;
  mapX: number;
  mapY: number;
  totalBeds: number;
  occupiedBeds: number;
  childrenHoused: number;
  status: ShelterStatus;
  hazardsSupported: HazardType[];
  adaAccessible: boolean;
  medicalStation: boolean;
  backupPower: boolean;
  safeguards: ShelterSafeguards;
  coordinatorPhone: string;
  version: number;
  updatedAt: string;
}

export interface BedReservation {
  id: string;
  shelterId: string;
  shelterName: string;
  bedsDelta: number;
  childrenDelta: number;
  responderName: string;
  partyReference: string;
  idempotencyKey: string;
  resultingOccupied: number;
  resultingVersion: number;
  createdAt: string;
}

export interface SosTicket {
  id: string;
  ticketCode: string;
  sourceChannel: SosChannel;
  hazardType: HazardType;
  severity: SosSeverity;
  status: SosStatus;
  callerName: string;
  contactPhone: string;
  peopleCount: number;
  childrenCount: number;
  unaccompaniedMinor: boolean;
  accessibilityNeeds: string;
  latitude: number;
  longitude: number;
  mapX: number;
  mapY: number;
  locationNote: string;
  triageNotes: string;
  assignedShelterId: string | null;
  assignedShelterName: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SupplyItem {
  id: string;
  hubName: string;
  district: string;
  itemName: string;
  category: SupplyCategory;
  unit: string;
  quantity: number;
  reorderLevel: number;
  latitude: number;
  longitude: number;
  mapX: number;
  mapY: number;
  updatedAt: string;
}

export interface VerifiedHelpline {
  id: string;
  agencyName: string;
  category: string;
  phoneNumber: string;
  languages: string[];
  hoursLabel: string;
  verifiedAt: string;
}

export interface OverviewPayload {
  shelters: Shelter[];
  reservations: BedReservation[];
  sosTickets: SosTicket[];
  supplies: SupplyItem[];
  helplines: VerifiedHelpline[];
}

export interface RaceSimulationResult {
  shelterId: string;
  shelterName: string;
  initialRemainingBeds: number;
  requestedEach: number;
  attempts: {
    responder: string;
    status: number;
    outcome: 'COMMITTED' | 'CONFLICT_PREVENTED';
    detail: string;
    durationMs: number;
  }[];
  finalOccupiedBeds: number;
  finalTotalBeds: number;
  finalVersion: number;
}
