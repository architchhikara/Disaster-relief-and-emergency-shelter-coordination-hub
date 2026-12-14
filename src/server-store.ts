import { randomUUID } from 'node:crypto';
import type {
  BedReservation,
  HazardType,
  OverviewPayload,
  RaceSimulationResult,
  Shelter,
  ShelterSafeguards,
  ShelterStatus,
  SosChannel,
  SosSeverity,
  SosTicket,
  SupplyItem,
  VerifiedHelpline,
} from './app/models/relief.models';

function computeShelterStatus(occupied: number, total: number): ShelterStatus {
  if (occupied >= total) return 'FULL';
  if (occupied / total >= 0.85) return 'NEAR_CAPACITY';
  return 'OPEN';
}

const nowIso = (): string => new Date().toISOString();
const minutesAgo = (mins: number): string => new Date(Date.now() - mins * 60_000).toISOString();

class AtomicReliefStore {
  private shelters: Shelter[] = [
    {
      id: 'sh-civic-01',
      code: 'SHL-NORTH-01',
      name: 'Civic Center North Gymnasium',
      district: 'Northridge Sector',
      address: '420 Civic Plaza Dr, Northridge',
      latitude: 37.8044,
      longitude: -122.2712,
      mapX: 28,
      mapY: 26,
      totalBeds: 240,
      occupiedBeds: 196,
      childrenHoused: 58,
      status: 'OPEN',
      hazardsSupported: ['FLOOD', 'EARTHQUAKE', 'HEATWAVE', 'LANDSLIDE'],
      adaAccessible: true,
      medicalStation: true,
      backupPower: true,
      safeguards: {
        childFriendlySpace: true,
        mhpssSupport: true,
        genderSafeWash: true,
        disabilityInclusive: true,
        familyUnityZones: true,
        schoolContinuityKit: true,
      },
      coordinatorPhone: '+1 (555) 210-4401',
      version: 14,
      updatedAt: minutesAgo(3),
    },
    {
      id: 'sh-bayview-02',
      code: 'SHL-EAST-02',
      name: 'Highland Community College Hall',
      district: 'East Basin',
      address: '1180 Terrace Blvd, East Basin',
      latitude: 37.7891,
      longitude: -122.2145,
      mapX: 72,
      mapY: 32,
      totalBeds: 180,
      occupiedBeds: 178,
      childrenHoused: 46,
      status: 'NEAR_CAPACITY',
      hazardsSupported: ['FLOOD', 'HEATWAVE', 'DROUGHT'],
      adaAccessible: true,
      medicalStation: true,
      backupPower: true,
      safeguards: {
        childFriendlySpace: true,
        mhpssSupport: true,
        genderSafeWash: true,
        disabilityInclusive: true,
        familyUnityZones: true,
        schoolContinuityKit: false,
      },
      coordinatorPhone: '+1 (555) 210-4408',
      version: 29,
      updatedAt: minutesAgo(1),
    },
    {
      id: 'sh-harbor-03',
      code: 'SHL-WEST-03',
      name: 'Westgate Municipal Armory',
      district: 'Harbor Heights',
      address: '890 Ridgecrest Ave, Harbor Heights',
      latitude: 37.7684,
      longitude: -122.3018,
      mapX: 22,
      mapY: 66,
      totalBeds: 320,
      occupiedBeds: 214,
      childrenHoused: 64,
      status: 'OPEN',
      hazardsSupported: ['FLOOD', 'EARTHQUAKE', 'LANDSLIDE'],
      adaAccessible: true,
      medicalStation: true,
      backupPower: true,
      safeguards: {
        childFriendlySpace: true,
        mhpssSupport: false,
        genderSafeWash: true,
        disabilityInclusive: true,
        familyUnityZones: true,
        schoolContinuityKit: true,
      },
      coordinatorPhone: '+1 (555) 210-4415',
      version: 11,
      updatedAt: minutesAgo(6),
    },
    {
      id: 'sh-mesa-04',
      code: 'SHL-SOUTH-04',
      name: 'Cedar Mesa Cooling & Relief Annex',
      district: 'South Valley',
      address: '2045 Mesquite Way, South Valley',
      latitude: 37.7412,
      longitude: -122.2489,
      mapX: 54,
      mapY: 74,
      totalBeds: 140,
      occupiedBeds: 140,
      childrenHoused: 31,
      status: 'FULL',
      hazardsSupported: ['HEATWAVE', 'DROUGHT', 'EARTHQUAKE'],
      adaAccessible: true,
      medicalStation: false,
      backupPower: true,
      safeguards: {
        childFriendlySpace: false,
        mhpssSupport: false,
        genderSafeWash: true,
        disabilityInclusive: true,
        familyUnityZones: true,
        schoolContinuityKit: false,
      },
      coordinatorPhone: '+1 (555) 210-4422',
      version: 37,
      updatedAt: minutesAgo(2),
    },
    {
      id: 'sh-mercy-05',
      code: 'SHL-CTRL-05',
      name: 'St. Jude Regional Field Pavilion',
      district: 'Central Uplands',
      address: '615 Summit Park Rd, Central Uplands',
      latitude: 37.7758,
      longitude: -122.2564,
      mapX: 49,
      mapY: 46,
      totalBeds: 200,
      occupiedBeds: 132,
      childrenHoused: 42,
      status: 'OPEN',
      hazardsSupported: ['FLOOD', 'EARTHQUAKE', 'HEATWAVE', 'LANDSLIDE', 'MEDICAL'],
      adaAccessible: true,
      medicalStation: true,
      backupPower: true,
      safeguards: {
        childFriendlySpace: true,
        mhpssSupport: true,
        genderSafeWash: true,
        disabilityInclusive: true,
        familyUnityZones: true,
        schoolContinuityKit: true,
      },
      coordinatorPhone: '+1 (555) 210-4430',
      version: 19,
      updatedAt: minutesAgo(4),
    },
    {
      id: 'sh-oak-06',
      code: 'SHL-NE-06',
      name: 'Oakridge Transit Depot Shelter',
      district: 'Riverbend East',
      address: '3310 Foothill Crossing, Riverbend',
      latitude: 37.7563,
      longitude: -122.1982,
      mapX: 81,
      mapY: 64,
      totalBeds: 120,
      occupiedBeds: 74,
      childrenHoused: 14,
      status: 'OPEN',
      hazardsSupported: ['FLOOD', 'HEATWAVE', 'DROUGHT'],
      adaAccessible: false,
      medicalStation: false,
      backupPower: true,
      safeguards: {
        childFriendlySpace: false,
        mhpssSupport: false,
        genderSafeWash: false,
        disabilityInclusive: false,
        familyUnityZones: true,
        schoolContinuityKit: false,
      },
      coordinatorPhone: '+1 (555) 210-4449',
      version: 8,
      updatedAt: minutesAgo(9),
    },
  ];

  private reservations: BedReservation[] = [
    {
      id: 'res-1001',
      shelterId: 'sh-bayview-02',
      shelterName: 'Highland Community College Hall',
      bedsDelta: 4,
      childrenDelta: 2,
      responderName: 'Capt. Elena Rostova (Unit 4B)',
      partyReference: 'Evac Bus #12 — Riverbend Family Unit',
      idempotencyKey: 'idem-seed-1001',
      resultingOccupied: 178,
      resultingVersion: 29,
      createdAt: minutesAgo(1),
    },
    {
      id: 'res-1002',
      shelterId: 'sh-civic-01',
      shelterName: 'Civic Center North Gymnasium',
      bedsDelta: 6,
      childrenDelta: 3,
      responderName: 'Maya Lin (Child Protection Intake)',
      partyReference: 'Family Intake #409 (CFS Enrolled)',
      idempotencyKey: 'idem-seed-1002',
      resultingOccupied: 196,
      resultingVersion: 14,
      createdAt: minutesAgo(3),
    },
    {
      id: 'res-1003',
      shelterId: 'sh-mercy-05',
      shelterName: 'St. Jude Regional Field Pavilion',
      bedsDelta: 3,
      childrenDelta: 1,
      responderName: 'Dr. Samuel Osei (EMS & MHPSS Triage)',
      partyReference: 'Pediatric Cold-Chain Transfer #88',
      idempotencyKey: 'idem-seed-1003',
      resultingOccupied: 132,
      resultingVersion: 19,
      createdAt: minutesAgo(4),
    },
  ];

  private sosTickets: SosTicket[] = [
    {
      id: 'sos-01',
      ticketCode: 'SOS-94A2',
      sourceChannel: 'SMS_WEBHOOK',
      hazardType: 'FLOOD',
      severity: 'CRITICAL',
      status: 'PENDING',
      callerName: 'Mateo Alvarez',
      contactPhone: '+1 (555) 892-3104',
      peopleCount: 5,
      childrenCount: 2,
      unaccompaniedMinor: false,
      accessibilityNeeds: 'Wheelchair ramp + pediatric insulin cold storage',
      latitude: 37.7615,
      longitude: -122.2884,
      mapX: 30,
      mapY: 72,
      locationNote: '2nd floor apartment above flooded underpass, 14th & Pine',
      triageNotes:
        'Water rising past ground floor. Two children (ages 6 & 11) and one mobility-impaired elder; requires family unity zone and gender-safe WASH.',
      assignedShelterId: null,
      assignedShelterName: null,
      createdAt: minutesAgo(4),
      updatedAt: minutesAgo(4),
    },
    {
      id: 'sos-02',
      ticketCode: 'SOS-94B7',
      sourceChannel: 'FIELD_RADIO',
      hazardType: 'LANDSLIDE',
      severity: 'CRITICAL',
      status: 'PENDING',
      callerName: 'School Evacuation Liaison (Crew Bravo)',
      contactPhone: '+1 (555) 892-4419',
      peopleCount: 3,
      childrenCount: 3,
      unaccompaniedMinor: true,
      accessibilityNeeds: 'Child protection social worker + MHPSS intake',
      latitude: 37.7469,
      longitude: -122.2392,
      mapX: 60,
      mapY: 79,
      locationNote: 'South Valley Hillside Community School Staging Point',
      triageNotes:
        'Three adolescents separated from guardians during hillside mudslide evacuation. Require verified Child-Friendly Space, MHPSS counselor, and reunification registry.',
      assignedShelterId: null,
      assignedShelterName: null,
      createdAt: minutesAgo(8),
      updatedAt: minutesAgo(8),
    },
    {
      id: 'sos-03',
      ticketCode: 'SOS-93E1',
      sourceChannel: 'MOBILE_APP',
      hazardType: 'HEATWAVE',
      severity: 'URGENT',
      status: 'DISPATCHED',
      callerName: 'Priya Nair',
      contactPhone: '+1 (555) 892-7720',
      peopleCount: 4,
      childrenCount: 2,
      unaccompaniedMinor: false,
      accessibilityNeeds: 'Infant hydration & nursing privacy area',
      latitude: 37.7985,
      longitude: -122.2641,
      mapX: 36,
      mapY: 34,
      locationNote: 'Northridge Terrace Apt 3B — extended power outage (104°F)',
      triageNotes: 'Mother with infant and 9-year-old daughter evacuated; routed to CFS-equipped cooling shelter.',
      assignedShelterId: 'sh-civic-01',
      assignedShelterName: 'Civic Center North Gymnasium',
      createdAt: minutesAgo(21),
      updatedAt: minutesAgo(14),
    },
    {
      id: 'sos-04',
      ticketCode: 'SOS-92C8',
      sourceChannel: 'SMS_WEBHOOK',
      hazardType: 'MEDICAL',
      severity: 'STANDARD',
      status: 'RESOLVED',
      callerName: 'David Park',
      contactPhone: '+1 (555) 892-1988',
      peopleCount: 2,
      childrenCount: 1,
      unaccompaniedMinor: false,
      accessibilityNeeds: 'Sign-language card / visual alert support',
      latitude: 37.7792,
      longitude: -122.2512,
      mapX: 52,
      mapY: 42,
      locationNote: 'Central Uplands Bus Terminal',
      triageNotes: 'Minor laceration treated; family reunited and checked into St. Jude Field Pavilion.',
      assignedShelterId: 'sh-mercy-05',
      assignedShelterName: 'St. Jude Regional Field Pavilion',
      createdAt: minutesAgo(45),
      updatedAt: minutesAgo(28),
    },
  ];

  private supplies: SupplyItem[] = [
    {
      id: 'sup-01',
      hubName: 'Civic Center North Depot',
      district: 'Northridge Sector',
      itemName: 'Potable Drinking Water (20L Jerrycans)',
      category: 'WATER',
      unit: 'jerrycans',
      quantity: 420,
      reorderLevel: 150,
      latitude: 37.8044,
      longitude: -122.2712,
      mapX: 31,
      mapY: 22,
      updatedAt: minutesAgo(5),
    },
    {
      id: 'sup-02',
      hubName: 'St. Jude Regional Field Pavilion',
      district: 'Central Uplands',
      itemName: 'Adolescent Girls Dignity & Menstrual WASH Kits',
      category: 'WASH_HYGIENE',
      unit: 'kits',
      quantity: 68,
      reorderLevel: 100,
      latitude: 37.7758,
      longitude: -122.2564,
      mapX: 46,
      mapY: 50,
      updatedAt: minutesAgo(2),
    },
    {
      id: 'sup-03',
      hubName: 'Westgate Municipal Armory',
      district: 'Harbor Heights',
      itemName: 'Infant & Maternal Nutrition + Safe Feeding Packs',
      category: 'FOOD',
      unit: 'packs',
      quantity: 310,
      reorderLevel: 120,
      latitude: 37.7684,
      longitude: -122.3018,
      mapX: 19,
      mapY: 62,
      updatedAt: minutesAgo(11),
    },
    {
      id: 'sup-04',
      hubName: 'Highland Community College Hall',
      district: 'East Basin',
      itemName: 'Child-Friendly Space & School-in-a-Box Learning Kits',
      category: 'CHILD_PROTECTION',
      unit: 'boxes',
      quantity: 22,
      reorderLevel: 30,
      latitude: 37.7891,
      longitude: -122.2145,
      mapX: 75,
      mapY: 28,
      updatedAt: minutesAgo(3),
    },
    {
      id: 'sup-05',
      hubName: 'St. Jude Regional Field Pavilion',
      district: 'Central Uplands',
      itemName: 'Cold-Chain Insulin, ORS & Trauma First-Aid Kits',
      category: 'MEDICAL',
      unit: 'kits',
      quantity: 64,
      reorderLevel: 80,
      latitude: 37.7758,
      longitude: -122.2564,
      mapX: 48,
      mapY: 52,
      updatedAt: minutesAgo(4),
    },
    {
      id: 'sup-06',
      hubName: 'Oakridge Transit Depot Shelter',
      district: 'Riverbend East',
      itemName: 'Solar Perimeter Lighting & Hand-Crank Radios (WASH Safety)',
      category: 'POWER',
      unit: 'units',
      quantity: 210,
      reorderLevel: 75,
      latitude: 37.7563,
      longitude: -122.1982,
      mapX: 84,
      mapY: 60,
      updatedAt: minutesAgo(16),
    },
    {
      id: 'sup-07',
      hubName: 'Cedar Mesa Cooling & Relief Annex',
      district: 'South Valley',
      itemName: 'Family Privacy Partitions, Cots & Thermal Blankets',
      category: 'SHELTER_GEAR',
      unit: 'sets',
      quantity: 38,
      reorderLevel: 60,
      latitude: 37.7412,
      longitude: -122.2489,
      mapX: 57,
      mapY: 70,
      updatedAt: minutesAgo(7),
    },
  ];

  private helplines: VerifiedHelpline[] = [
    {
      id: 'hl-01',
      agencyName: 'Municipal Emergency Operations Center (Civil Protection / SEDEC)',
      category: 'Municipal Dispatch',
      phoneNumber: '311 / +1 (800) 555-0199',
      languages: ['English', 'Portuguese', 'Spanish', 'French', 'Hindi'],
      hoursLabel: '24/7 Active Command',
      verifiedAt: minutesAgo(12),
    },
    {
      id: 'hl-02',
      agencyName: 'Child Protection, Unaccompanied Minor & Family Reunification Desk',
      category: 'Child Protection & Reunification',
      phoneNumber: '+1 (800) 555-0163',
      languages: ['English', 'Portuguese', 'Spanish', 'French', 'Hindi'],
      hoursLabel: '24/7 Safeguarding Referral',
      verifiedAt: minutesAgo(9),
    },
    {
      id: 'hl-03',
      agencyName: 'Confidential GBV Protection & Adolescent Girls Support Line',
      category: 'GBV & Safe Shelter Referral',
      phoneNumber: '+1 (800) 555-0181',
      languages: ['English', 'Portuguese', 'Spanish', 'French'],
      hoursLabel: '24/7 Confidential Helpline',
      verifiedAt: minutesAgo(15),
    },
    {
      id: 'hl-04',
      agencyName: 'Regional MHPSS Psychosocial First Aid & Pediatric Triage',
      category: 'Medical & Psychosocial Support',
      phoneNumber: '+1 (800) 555-0174',
      languages: ['English', 'Portuguese', 'Spanish', 'Hindi'],
      hoursLabel: '24/7 Clinical & MHPSS',
      verifiedAt: minutesAgo(24),
    },
    {
      id: 'hl-05',
      agencyName: 'Swift-Water Flood & Landslide Rescue Hotline',
      category: 'Flood & Landslide Rescue',
      phoneNumber: '+1 (800) 555-0142',
      languages: ['English', 'Portuguese', 'Spanish'],
      hoursLabel: '24/7 Emergency Dispatch',
      verifiedAt: minutesAgo(18),
    },
  ];

  private shelterLocks = new Map<string, Promise<void>>();
  private idempotencyLog = new Map<string, BedReservation>();

  private async withShelterLock<T>(shelterId: string, fn: () => Promise<T>): Promise<T> {
    const previous = this.shelterLocks.get(shelterId) ?? Promise.resolve();
    let releaseLock!: () => void;
    const current = new Promise<void>((resolve) => {
      releaseLock = resolve;
    });
    const chained = previous.then(() => current);
    this.shelterLocks.set(shelterId, chained);

    await previous;
    try {
      return await fn();
    } finally {
      releaseLock();
      if (this.shelterLocks.get(shelterId) === chained) {
        this.shelterLocks.delete(shelterId);
      }
    }
  }

  getOverview(): OverviewPayload {
    return {
      shelters: this.shelters.map((s) => ({ ...s, safeguards: { ...s.safeguards } })),
      reservations: this.reservations.slice(0, 20).map((r) => ({ ...r })),
      sosTickets: this.sosTickets.map((t) => ({ ...t })),
      supplies: this.supplies.map((i) => ({ ...i })),
      helplines: this.helplines.map((h) => ({ ...h })),
    };
  }

  async reserveBeds(params: {
    shelterId: string;
    bedsDelta: number;
    childrenDelta?: number;
    responderName: string;
    partyReference: string;
    idempotencyKey: string;
  }): Promise<{ shelter: Shelter; reservation: BedReservation; idempotentReplay: boolean }> {
    const { shelterId, bedsDelta, responderName, partyReference, idempotencyKey } = params;
    const childrenDelta = params.childrenDelta ?? 0;

    return this.withShelterLock(shelterId, async () => {
      const existing = this.idempotencyLog.get(idempotencyKey);
      if (existing) {
        const shelter = this.shelters.find((s) => s.id === existing.shelterId);
        if (shelter) {
          return {
            shelter: { ...shelter, safeguards: { ...shelter.safeguards } },
            reservation: { ...existing },
            idempotentReplay: true,
          };
        }
      }

      const shelter = this.shelters.find((s) => s.id === shelterId);
      if (!shelter) {
        throw Object.assign(new Error('Shelter not found.'), { statusCode: 404 });
      }

      if (!Number.isInteger(bedsDelta) || bedsDelta === 0) {
        throw Object.assign(new Error('Bed delta must be a non-zero integer.'), { statusCode: 400 });
      }

      const nextOccupied = shelter.occupiedBeds + bedsDelta;
      if (nextOccupied > shelter.totalBeds) {
        const remaining = shelter.totalBeds - shelter.occupiedBeds;
        throw Object.assign(
          new Error(
            `Atomic lock rejected overbooking: requested ${bedsDelta} bed(s), only ${remaining} remaining at ${shelter.name}.`,
          ),
          { statusCode: 409 },
        );
      }
      if (nextOccupied < 0) {
        throw Object.assign(
          new Error('Cannot release more beds than are currently occupied.'),
          { statusCode: 400 },
        );
      }

      const nextChildren = Math.max(0, Math.min(nextOccupied, shelter.childrenHoused + childrenDelta));

      shelter.occupiedBeds = nextOccupied;
      shelter.childrenHoused = nextChildren;
      shelter.status = computeShelterStatus(shelter.occupiedBeds, shelter.totalBeds);
      shelter.version += 1;
      shelter.updatedAt = nowIso();

      const reservation: BedReservation = {
        id: `res-${randomUUID().slice(0, 8)}`,
        shelterId: shelter.id,
        shelterName: shelter.name,
        bedsDelta,
        childrenDelta,
        responderName: responderName.trim(),
        partyReference: partyReference.trim(),
        idempotencyKey,
        resultingOccupied: shelter.occupiedBeds,
        resultingVersion: shelter.version,
        createdAt: shelter.updatedAt,
      };

      this.reservations.unshift(reservation);
      this.idempotencyLog.set(idempotencyKey, reservation);

      return {
        shelter: { ...shelter, safeguards: { ...shelter.safeguards } },
        reservation: { ...reservation },
        idempotentReplay: false,
      };
    });
  }

  async updateSafeguards(
    shelterId: string,
    patch: Partial<ShelterSafeguards>,
  ): Promise<Shelter> {
    return this.withShelterLock(shelterId, async () => {
      const shelter = this.shelters.find((s) => s.id === shelterId);
      if (!shelter) {
        throw Object.assign(new Error('Shelter not found.'), { statusCode: 404 });
      }
      shelter.safeguards = {
        ...shelter.safeguards,
        ...patch,
      };
      if (patch.disabilityInclusive !== undefined) {
        shelter.adaAccessible = patch.disabilityInclusive;
      }
      shelter.version += 1;
      shelter.updatedAt = nowIso();
      return { ...shelter, safeguards: { ...shelter.safeguards } };
    });
  }

  async simulateConcurrentRace(shelterId: string): Promise<RaceSimulationResult> {
    const shelter = this.shelters.find((s) => s.id === shelterId);
    if (!shelter) {
      throw Object.assign(new Error('Shelter not found.'), { statusCode: 404 });
    }

    const remaining = shelter.totalBeds - shelter.occupiedBeds;
    const requestedEach = remaining > 0 ? remaining : 1;

    const runAttempt = async (responder: string, delayMs: number) => {
      const started = Date.now();
      await new Promise((r) => setTimeout(r, delayMs));
      try {
        const result = await this.reserveBeds({
          shelterId,
          bedsDelta: requestedEach,
          childrenDelta: 0,
          responderName: responder,
          partyReference: 'Concurrent Race Test Party',
          idempotencyKey: `race-${randomUUID()}`,
        });
        return {
          responder,
          status: 200,
          outcome: 'COMMITTED' as const,
          detail: `Committed ${requestedEach} bed(s). Shelter row version → v${result.shelter.version}.`,
          durationMs: Date.now() - started,
        };
      } catch (err: unknown) {
        const errorObj = err as Error & { statusCode?: number };
        return {
          responder,
          status: errorObj.statusCode ?? 409,
          outcome: 'CONFLICT_PREVENTED' as const,
          detail: errorObj.message,
          durationMs: Date.now() - started,
        };
      }
    };

    const attempts = await Promise.all([
      runAttempt('Responder Alpha (Unit 12)', 5),
      runAttempt('Responder Beta (Unit 19)', 5),
    ]);

    return {
      shelterId: shelter.id,
      shelterName: shelter.name,
      initialRemainingBeds: remaining,
      requestedEach,
      attempts,
      finalOccupiedBeds: shelter.occupiedBeds,
      finalTotalBeds: shelter.totalBeds,
      finalVersion: shelter.version,
    };
  }

  createShelter(input: {
    name: string;
    district: string;
    address: string;
    totalBeds: number;
    latitude: number;
    longitude: number;
    hazardsSupported: HazardType[];
    adaAccessible: boolean;
    medicalStation: boolean;
    backupPower: boolean;
    safeguards: ShelterSafeguards;
    coordinatorPhone: string;
  }): Shelter {
    const count = this.shelters.length + 1;
    const mapX = Math.min(88, Math.max(12, Math.round(50 + (input.longitude + 122.25) * 420)));
    const mapY = Math.min(86, Math.max(14, Math.round(50 - (input.latitude - 37.775) * 750)));
    const shelter: Shelter = {
      id: `sh-${randomUUID().slice(0, 8)}`,
      code: `SHL-NEW-0${count}`,
      name: input.name.trim(),
      district: input.district.trim(),
      address: input.address.trim(),
      latitude: input.latitude,
      longitude: input.longitude,
      mapX,
      mapY,
      totalBeds: input.totalBeds,
      occupiedBeds: 0,
      childrenHoused: 0,
      status: 'OPEN',
      hazardsSupported: input.hazardsSupported.length ? input.hazardsSupported : ['FLOOD'],
      adaAccessible: input.adaAccessible,
      medicalStation: input.medicalStation,
      backupPower: input.backupPower,
      safeguards: { ...input.safeguards },
      coordinatorPhone: input.coordinatorPhone.trim(),
      version: 1,
      updatedAt: nowIso(),
    };
    this.shelters.unshift(shelter);
    return { ...shelter, safeguards: { ...shelter.safeguards } };
  }

  createSosTicket(input: {
    sourceChannel: SosChannel;
    hazardType: HazardType;
    severity: SosSeverity;
    callerName: string;
    contactPhone: string;
    peopleCount: number;
    childrenCount: number;
    unaccompaniedMinor: boolean;
    accessibilityNeeds: string;
    latitude: number;
    longitude: number;
    locationNote: string;
    triageNotes: string;
  }): SosTicket {
    const mapX = Math.min(88, Math.max(12, Math.round(50 + (input.longitude + 122.25) * 420)));
    const mapY = Math.min(86, Math.max(14, Math.round(50 - (input.latitude - 37.775) * 750)));
    const timestamp = nowIso();
    const ticket: SosTicket = {
      id: `sos-${randomUUID().slice(0, 8)}`,
      ticketCode: `SOS-${randomUUID().slice(0, 4).toUpperCase()}`,
      sourceChannel: input.sourceChannel,
      hazardType: input.hazardType,
      severity: input.unaccompaniedMinor ? 'CRITICAL' : input.severity,
      status: 'PENDING',
      callerName: input.callerName.trim(),
      contactPhone: input.contactPhone.trim(),
      peopleCount: input.peopleCount,
      childrenCount: Math.min(input.peopleCount, Math.max(0, input.childrenCount)),
      unaccompaniedMinor: input.unaccompaniedMinor,
      accessibilityNeeds: input.accessibilityNeeds.trim() || 'Standard intake',
      latitude: input.latitude,
      longitude: input.longitude,
      mapX,
      mapY,
      locationNote: input.locationNote.trim(),
      triageNotes: input.triageNotes.trim(),
      assignedShelterId: null,
      assignedShelterName: null,
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    this.sosTickets.unshift(ticket);
    return { ...ticket };
  }

  async dispatchSosToShelter(
    ticketId: string,
    shelterId: string,
    responderName: string,
  ): Promise<{ ticket: SosTicket; shelter: Shelter; reservation: BedReservation }> {
    const ticket = this.sosTickets.find((t) => t.id === ticketId);
    if (!ticket) {
      throw Object.assign(new Error('SOS ticket not found.'), { statusCode: 404 });
    }
    if (ticket.status === 'RESOLVED') {
      throw Object.assign(new Error('Ticket is already resolved.'), { statusCode: 409 });
    }

    const booking = await this.reserveBeds({
      shelterId,
      bedsDelta: ticket.peopleCount,
      childrenDelta: ticket.childrenCount,
      responderName: responderName || 'EOC Dispatch Desk',
      partyReference: `${ticket.ticketCode} (${ticket.callerName})`,
      idempotencyKey: `dispatch-${ticket.id}-${shelterId}`,
    });

    ticket.status = 'DISPATCHED';
    ticket.assignedShelterId = booking.shelter.id;
    ticket.assignedShelterName = booking.shelter.name;
    ticket.updatedAt = nowIso();

    return {
      ticket: { ...ticket },
      shelter: booking.shelter,
      reservation: booking.reservation,
    };
  }

  resolveSosTicket(ticketId: string): SosTicket {
    const ticket = this.sosTickets.find((t) => t.id === ticketId);
    if (!ticket) {
      throw Object.assign(new Error('SOS ticket not found.'), { statusCode: 404 });
    }
    ticket.status = 'RESOLVED';
    ticket.updatedAt = nowIso();
    return { ...ticket };
  }

  adjustSupply(supplyId: string, delta: number): SupplyItem {
    const item = this.supplies.find((s) => s.id === supplyId);
    if (!item) {
      throw Object.assign(new Error('Supply inventory record not found.'), { statusCode: 404 });
    }
    if (!Number.isInteger(delta) || delta === 0) {
      throw Object.assign(new Error('Adjustment delta must be a non-zero integer.'), { statusCode: 400 });
    }
    const nextQty = item.quantity + delta;
    if (nextQty < 0) {
      throw Object.assign(
        new Error(`Insufficient stock: only ${item.quantity} ${item.unit} available.`),
        { statusCode: 409 },
      );
    }
    item.quantity = nextQty;
    item.updatedAt = nowIso();
    return { ...item };
  }

  addHelpline(input: {
    agencyName: string;
    category: string;
    phoneNumber: string;
    languages: string[];
    hoursLabel: string;
  }): VerifiedHelpline {
    const helpline: VerifiedHelpline = {
      id: `hl-${randomUUID().slice(0, 8)}`,
      agencyName: input.agencyName.trim(),
      category: input.category.trim(),
      phoneNumber: input.phoneNumber.trim(),
      languages: input.languages.length ? input.languages : ['English'],
      hoursLabel: input.hoursLabel.trim() || '24/7 Active',
      verifiedAt: nowIso(),
    };
    this.helplines.unshift(helpline);
    return { ...helpline };
  }
}

export const reliefStore = new AtomicReliefStore();
