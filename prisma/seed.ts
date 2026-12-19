// prisma/seed.ts
import { prisma } from "@/lib/prisma";
import bcrypt from 'bcryptjs';
import { calculateMilesDistance } from "@/lib/utils/geo";
import {
  determineSubOrderPrice,
  determineDeliveryFee,
  applyDiscountRule,
} from "@/lib/utils/order-helpers";

async function main() {
  console.log("🚀 Start seeding a robust database...");

  // ==========================================
  // 1. CLEANUP EXISTING DATA (FK-safe order)
  // ==========================================
  console.log("🧹 Deep cleaning database collections...");
  await prisma.companyNotification.deleteMany({});
  await prisma.adminLog.deleteMany({});
  await prisma.notification.deleteMany({});
  await prisma.expense.deleteMany({});
  await prisma.subOrder.deleteMany({});
  await prisma.deliveryGroup.deleteMany({});
  await prisma.order.deleteMany({});
  await prisma.customerAddress.deleteMany({});
  await prisma.account.deleteMany({});
  await prisma.session.deleteMany({});
  await prisma.verificationToken.deleteMany({});
  await prisma.passwordResetToken.deleteMany({});
  await prisma.user.deleteMany({});
  await prisma.companyAddress.deleteMany({});
  await prisma.deliverySetup1.deleteMany({});
  await prisma.deliverySetup2.deleteMany({});
  await prisma.processingRule.deleteMany({});
  await prisma.discountRule.deleteMany({});
  await prisma.currency.deleteMany({});
  await prisma.variantPartialService.deleteMany({});
  await prisma.clothPartialService.deleteMany({});
  await prisma.variant.deleteMany({});
  await prisma.cloth.deleteMany({});
  await prisma.customerOrderSequence.deleteMany({});
  await prisma.orderNumberCounter.deleteMany({});

  const hashedPassword = await bcrypt.hash("securePassword123", 10);
  const now = new Date();

  // Date helpers: always produce valid past timestamps relative to run time
  const dateInCurrentMonth = (progress: number, hour = 10) => {
    const start = new Date(now.getFullYear(), now.getMonth(), 1, hour, 0, 0).getTime();
    const end = Math.max(start, now.getTime() - 60 * 60 * 1000);
    return new Date(start + (end - start) * Math.min(Math.max(progress, 0), 1));
  };
  const dateInPastMonth = (monthsBack: number, day: number, hour = 11) =>
    new Date(now.getFullYear(), now.getMonth() - monthsBack, day, hour, 15, 0);
  const addHours = (date: Date, hours: number) =>
    new Date(date.getTime() + hours * 60 * 60 * 1000);

  // ==========================================
  // 2. COMPANY WORKPLACES (Hubs)
  // ==========================================
  console.log("🏢 Seeding company workplaces...");
  const hubIkoyi = await prisma.companyAddress.create({
    data: {
      address: "Plot 14, Kingsway Road, Ikoyi, Lagos, Nigeria",
      latitude: 6.4549,
      longitude: 3.4244,
      isActive: true,
    },
  });
  const hubLekki = await prisma.companyAddress.create({
    data: {
      address: "Block 5, Admiralty Way, Lekki Phase 1, Lagos, Nigeria",
      latitude: 6.4474,
      longitude: 3.4716,
      isActive: true,
    },
  });
  const hubAbuja = await prisma.companyAddress.create({
    data: {
      address: "22 Aminu Kano Crescent, Wuse II, Abuja, Nigeria",
      latitude: 9.0765,
      longitude: 7.4765,
      isActive: true,
    },
  });
  const hubYabaInactive = await prisma.companyAddress.create({
    data: {
      address: "18 Herbert Macaulay Way, Yaba, Lagos, Nigeria",
      latitude: 6.5095,
      longitude: 3.3711,
      isActive: false,
    },
  });

  // ==========================================
  // 3. SEED USERS (Superadmin, Admins, Customers)
  // ==========================================
  console.log("👥 Seeding users with RBAC scopes & workplaces...");
  const FULL_SEEN_SCOPES = ['orders:read', 'orders:update_status', 'analytics:read'];

  const superAdmin = await prisma.user.create({
    data: {
      name: "Chief Operations Officer",
      email: "superadmin@laundryapp.com",
      emailVerified: now,
      password: hashedPassword,
      role: "superadmin",
      adminApproved: true,
      scopes: FULL_SEEN_SCOPES,
      accounts: {
        create: {
          type: "credentials",
          provider: "local",
          providerAccountId: "local-superadmin-001",
        },
      },
    },
  });

  const adminIkoyi = await prisma.user.create({
    data: {
      name: "Ikoyi Hub Manager",
      email: "ikoyi.manager@laundryapp.com",
      emailVerified: now,
      password: hashedPassword,
      role: "admin",
      adminApproved: true,
      scopes: FULL_SEEN_SCOPES,
      workplaces: { connect: [{ id: hubIkoyi.id }] },
    },
  });

  const adminLagosMulti = await prisma.user.create({
    data: {
      name: "Lagos Operations Manager",
      email: "lagos.manager@laundryapp.com",
      emailVerified: now,
      password: hashedPassword,
      role: "admin",
      adminApproved: true,
      scopes: FULL_SEEN_SCOPES,
      workplaces: { connect: [{ id: hubIkoyi.id }, { id: hubLekki.id }] },
    },
  });

  const adminAbujaReadOnly = await prisma.user.create({
    data: {
      name: "Abuja Analytics Clerk",
      email: "abuja.clerk@laundryapp.com",
      emailVerified: now,
      password: hashedPassword,
      role: "admin",
      adminApproved: true,
      scopes: ['orders:read', 'analytics:read'],
      workplaces: { connect: [{ id: hubAbuja.id }] },
    },
  });

  const pendingAdmin = await prisma.user.create({
    data: {
      name: "Tunde Adeyemi (Pending)",
      email: "pending.admin@laundryapp.com",
      emailVerified: now,
      password: hashedPassword,
      role: "admin",
      adminApproved: false,
      scopes: [],
    },
  });

  // Customers
  const customerA = await prisma.user.create({
    data: {
      name: "Babajide Kolawole",
      email: "jide@example.com",
      emailVerified: now,
      password: hashedPassword,
      role: "customer",
      adminApproved: false,
    },
  });

  const customerB = await prisma.user.create({
    data: {
      name: "Chioma Nwachukwu",
      email: "chioma@example.com",
      emailVerified: now,
      password: hashedPassword,
      role: "customer",
      adminApproved: false,
      accounts: {
        create: {
          type: "oauth",
          provider: "google",
          providerAccountId: "google-chioma-001",
        },
      },
    },
  });

  const customerC = await prisma.user.create({
    data: {
      name: "Ibrahim Danjuma",
      email: "ibrahim@example.com",
      emailVerified: now,
      password: hashedPassword,
      role: "customer",
      adminApproved: false,
    },
  });

  const customerD = await prisma.user.create({
    data: {
      name: "Amaka Okafor",
      email: "amaka@example.com",
      emailVerified: now,
      password: hashedPassword,
      role: "customer",
      adminApproved: false,
    },
  });

  const unverifiedCustomer = await prisma.user.create({
    data: {
      name: "Seyi Balogun",
      email: "seyi.unverified@example.com",
      emailVerified: null,
      password: hashedPassword,
      role: "customer",
      adminApproved: false,
    },
  });

  // Tokens for auth flow testing
  await prisma.verificationToken.create({
    data: {
      identifier: unverifiedCustomer.email,
      token: "seed-verify-token-001",
      expires: addHours(now, 24),
    },
  });
  await prisma.passwordResetToken.create({
    data: {
      identifier: customerA.email,
      token: "seed-reset-token-001",
      expires: addHours(now, 2),
    },
  });

  // ==========================================
  // 4. CUSTOMER ADDRESSES
  // ==========================================
  console.log("📍 Seeding customer addresses...");
  const addrAHome = await prisma.customerAddress.create({
    data: {
      userId: customerA.id,
      label: "Home (Primary)",
      address: "12 Joel Ogunnaike St, Ikeja GRA, Lagos",
      latitude: 6.5944,
      longitude: 3.3510,
      isDefault: true,
    },
  });
  const addrAOffice = await prisma.customerAddress.create({
    data: {
      userId: customerA.id,
      label: "Office",
      address: "Heritage Place, Alfred Rewane Rd, Ikoyi, Lagos",
      latitude: 6.4478,
      longitude: 3.4316,
      isDefault: false,
    },
  });
  const addrBHome = await prisma.customerAddress.create({
    data: {
      userId: customerB.id,
      label: "Lekki Apartment",
      address: "Block C4, Admiralty Way, Lekki Phase 1, Lagos",
      latitude: 6.4492,
      longitude: 3.4795,
      isDefault: true,
    },
  });
  const addrBStudio = await prisma.customerAddress.create({
    data: {
      userId: customerB.id,
      label: "Studio",
      address: "42 Bode Thomas St, Surulere, Lagos",
      latitude: 6.4892,
      longitude: 3.3538,
      isDefault: false,
    },
  });
  const addrCHome = await prisma.customerAddress.create({
    data: {
      userId: customerC.id,
      label: "Maitama Residence",
      address: "8 Gana Street, Maitama, Abuja",
      latitude: 9.0858,
      longitude: 7.4951,
      isDefault: true,
    },
  });
  const addrDHome = await prisma.customerAddress.create({
    data: {
      userId: customerD.id,
      label: "VI Penthouse",
      address: "15 Adeola Odeku St, Victoria Island, Lagos",
      latitude: 6.4281,
      longitude: 3.4219,
      isDefault: true,
    },
  });

  // ==========================================
  // 5. CURRENCIES, DISCOUNTS, PROCESSING & DELIVERY RULES
  // ==========================================
  console.log("⚙️ Seeding pricing utilities and rules...");
  // Decimal(10, 4)-safe multipliers relative to NGN
  const ngn = await prisma.currency.create({ data: { code: "NGN", multiplier: 1.0000 } });
  const usd = await prisma.currency.create({ data: { code: "USD", multiplier: 0.0007 } });
  const gbp = await prisma.currency.create({ data: { code: "GBP", multiplier: 0.0005 } });
  const eur = await prisma.currency.create({ data: { code: "EUR", multiplier: 0.0006 } });

  const currencyMap = new Map([
    [ngn.code, Number(ngn.multiplier)],
    [usd.code, Number(usd.multiplier)],
    [gbp.code, Number(gbp.multiplier)],
    [eur.code, Number(eur.multiplier)],
  ]);

  const discountWelcome = await prisma.discountRule.create({
    data: { code: "WELCOME15", type: "cart", percentage: 15.0, capNaira: 3500.0, active: true },
  });
  const discountFreeShip = await prisma.discountRule.create({
    data: { code: "FREESHIP", type: "delivery", percentage: 100.0, capNaira: 2500.0, active: true },
  });
  const discountServices = await prisma.discountRule.create({
    data: { code: "SERVICE10", type: "services", percentage: 10.0, capNaira: 1500.0, active: true },
  });
  await prisma.discountRule.create({
    data: { code: "OLDEXPIRED", type: "cart", percentage: 25.0, capNaira: 5000.0, active: false },
  });

  // Note: order-helpers.ts computes surchargeFactor = 1 + processingMultiplier
  const procStandard = await prisma.processingRule.create({
    data: { name: "Standard Delivery (3-5 Days)", multiplier: 0.0000 },
  });
  const procExpress = await prisma.processingRule.create({
    data: { name: "24-Hour Express", multiplier: 0.4000 },
  });
  const procSameDay = await prisma.processingRule.create({
    data: { name: "Same Day Flash", multiplier: 0.7500 },
  });

  const setup1Data = [
    { miles: "0-5", pricePerMile: 500.0 },
    { miles: "5-15", pricePerMile: 900.0 },
    { miles: "15-30", pricePerMile: 1500.0 },
    { miles: "30-100", pricePerMile: 2500.0 },
  ];
  const setup2Data = [
    { quantity: "1-3", multiplier: 1.0 },
    { quantity: "4-7", multiplier: 1.25 },
    { quantity: "8-20", multiplier: 1.5 },
    { quantity: "21-100", multiplier: 2.0 },
  ];
  await prisma.deliverySetup1.createMany({ data: setup1Data });
  await prisma.deliverySetup2.createMany({ data: setup2Data });

  // ==========================================
  // 6. CATALOGUE (All Cloth / Variant / Partial Service Modes)
  // ==========================================
  console.log("👕 Seeding cloth catalogue...");
  // A) Standard price + clothPartialServices
  const clothNative = await prisma.cloth.create({
    data: {
      name: "Premium Agbada / Kaftan",
      description: "Traditional heavy starching, laundering, or embroidery treatment options",
      basePrice: 5500.0,
      isPriceNull: false,
      imageUrl: "https://images.unsplash.com/photo-1594938298603-c8148c4dae35?w=800",
    },
  });
  const cpsNativeStarch = await prisma.clothPartialService.create({
    data: { clothId: clothNative.id, name: "Extra Heavy Starching", price: 1500.0 },
  });
  const cpsNativeEmbroidery = await prisma.clothPartialService.create({
    data: { clothId: clothNative.id, name: "Embroidery Touch-Up", price: 2500.0 },
  });

  const clothShirt = await prisma.cloth.create({
    data: {
      name: "Casual Button-Up Shirt",
      description: "Standard daily business casual shirt wash & press",
      basePrice: 1200.0,
      isPriceNull: false,
      imageUrl: "https://images.unsplash.com/photo-1602810318383-e386cc2a3ccf?w=800",
    },
  });
  const cpsShirtPressOnly = await prisma.clothPartialService.create({
    data: { clothId: clothShirt.id, name: "Pressing Only", price: 600.0 },
  });
  await prisma.clothPartialService.create({
    data: { clothId: clothShirt.id, name: "Collar & Cuff Whitening", price: 500.0 },
  });

  const clothDuvet = await prisma.cloth.create({
    data: {
      name: "Luxury Duvet / Comforter",
      description: "Deep cleaning with hypoallergenic detergents",
      basePrice: 8000.0,
      isPriceNull: false,
    },
  });
  const cpsDuvetAllergen = await prisma.clothPartialService.create({
    data: { clothId: clothDuvet.id, name: "Anti-Allergen Treatment", price: 2000.0 },
  });

  await prisma.cloth.create({
    data: {
      name: "Bed Sheet Set (King)",
      description: "Crisp laundering and steam finishing for king-size bedding",
      basePrice: 3500.0,
      isPriceNull: false,
    },
  });

  // B) Standalone Special Order cloth (basePrice: null, isPriceNull: false)
  const clothCouture = await prisma.cloth.create({
    data: {
      name: "Bridal Wedding Gown",
      description: "Manual inspection required before quoting for lace, veil, and beadwork",
      basePrice: null,
      isPriceNull: false,
    },
  });

  // C) Priced-by-Type cloths (isPriceNull: true) with variants & variantPartialServices
  const clothSuit = await prisma.cloth.create({
    data: {
      name: "Designer Suit",
      description: "Corporate standard dry cleaning using fabric protective agents",
      isPriceNull: true,
      imageUrl: "https://images.unsplash.com/photo-1593030761757-71fae45fa0e7?w=800",
      variants: {
        create: [
          { name: "2-Piece Suit Suite", price: 4500.0, isPriceNull: false },
          { name: "3-Piece Luxury Suit Suite", price: 6500.0, isPriceNull: false },
          { name: "Bespoke Tuxedo", price: null, isPriceNull: false }, // Special quote variant
        ],
      },
    },
    include: { variants: true },
  });
  const variant2Piece = clothSuit.variants.find((v) => v.name === "2-Piece Suit Suite")!;
  const variant3Piece = clothSuit.variants.find((v) => v.name === "3-Piece Luxury Suit Suite")!;
  const variantTuxedo = clothSuit.variants.find((v) => v.name === "Bespoke Tuxedo")!;
  await prisma.variantPartialService.create({
    data: { variantId: variant2Piece.id, name: "Express Steam Press", price: 1500.0 },
  });
  const vpsSuitStain = await prisma.variantPartialService.create({
    data: { variantId: variant3Piece.id, name: "Deep Chemical Stain Extraction", price: 2500.0 },
  });

  const clothDress = await prisma.cloth.create({
    data: {
      name: "Evening Gown / Party Dress",
      description: "Delicate fabric care and steaming",
      isPriceNull: true,
      imageUrl: "https://images.unsplash.com/photo-1566174053879-31528523f8ae?w=800",
      variants: {
        create: [
          { name: "Short Cocktail Dress", price: 3000.0, isPriceNull: false },
          { name: "Full-Length Gown", price: 5000.0, isPriceNull: false },
        ],
      },
    },
    include: { variants: true },
  });
  const variantShortDress = clothDress.variants.find((v) => v.name === "Short Cocktail Dress")!;
  const variantLongDress = clothDress.variants.find((v) => v.name === "Full-Length Gown")!;
  const vpsSequins = await prisma.variantPartialService.create({
    data: { variantId: variantShortDress.id, name: "Sequins & Beading Protection", price: 1000.0 },
  });
  await prisma.variantPartialService.create({
    data: { variantId: variantLongDress.id, name: "Delicate Silk Steaming", price: 1800.0 },
  });

  // D) Priced-by-Type where variant itself is price-null (priced strictly by its services)
  const clothLeather = await prisma.cloth.create({
    data: {
      name: "Leather & Suede Outerwear",
      description: "Specialist hide cleaning and conditioning",
      isPriceNull: true,
      variants: {
        create: [{ name: "Leather Jacket", price: null, isPriceNull: true }],
      },
    },
    include: { variants: true },
  });
  const variantLeatherJacket = clothLeather.variants[0];
  const vpsLeatherRestore = await prisma.variantPartialService.create({
    data: { variantId: variantLeatherJacket.id, name: "Full Restoration Clean", price: 7500.0 },
  });
  await prisma.variantPartialService.create({
    data: { variantId: variantLeatherJacket.id, name: "Conditioning & Buffing", price: 4500.0 },
  });

  // ==========================================
  // 7. HELPER TO CREATE ACCURATE ORDERS
  // ==========================================
  type SeedSubInput = {
    clothId: string;
    variantId?: string | null;
    clothPartialServiceId?: string | null;
    variantPartialServiceId?: string | null;
    subOrderName: string;
    quantity: number;
    basePriceNgn: number | null;
    status?: string | null;
  };

  type SeedGroupInput = {
    deliveryMode: "none" | "pick" | "return" | "both";
    processingRule: { id: string; name: string; multiplier: any };
    pickAddress?: { id: string; address: string; latitude: number; longitude: number } | null;
    returnAddress?: { id: string; address: string; latitude: number; longitude: number } | null;
    groupStatus: string | null; // Must be null when order is Initiated, Confirmed, Paid, or Canceled
    subOrders: SeedSubInput[];
  };

  type SeedOrderInput = {
    id: string;
    user: { id: string; email: string };
    phoneNumber: string;
    hub: { id: string; address: string; latitude: number; longitude: number };
    currencyCode: string;
    status: "Initiated" | "Confirmed" | "Paid" | "Processing" | "Processed" | "Delivered" | "Canceled";
    discountRule?: { id: string; code: string; type: string; percentage: any; capNaira: any } | null;
    createdAt: Date;
    paymentDate?: Date | null;
    invoiceIssued: boolean;
    groups: SeedGroupInput[];
  };

  const customerOrderCounts = new Map<string, number>();

  async function seedOrder(input: SeedOrderInput) {
    const currMult = currencyMap.get(input.currencyCode) ?? 1;
    let containsSpecial = false;
    let rawServiceTotal = 0;
    let rawPickTotal = 0;
    let rawReturnTotal = 0;

    // Rule enforcement: Paid/Initiated/Confirmed/Canceled MUST have null group/sub statuses
    const isOrderOnlyStatus = ["Initiated", "Confirmed", "Paid", "Canceled"].includes(input.status);
    const sharedPickCode = input.groups.some((g) => g.pickAddress)
      ? `PK-${input.id.slice(-4)}`
      : null;

    const preparedGroups = input.groups.map((g, idx) => {
      const totalQty = g.subOrders.reduce((s, so) => s + so.quantity, 0);
      let miles = 0;
      let pickFee = 0;
      let returnFee = 0;

      if (g.pickAddress && (g.deliveryMode === "pick" || g.deliveryMode === "both")) {
        const pMiles = calculateMilesDistance(
          input.hub.latitude,
          input.hub.longitude,
          g.pickAddress.latitude,
          g.pickAddress.longitude
        );
        miles += pMiles;
        pickFee = Number(
          determineDeliveryFee({
            miles: pMiles,
            totalQuantity: totalQty,
            deliverySetups1: setup1Data,
            deliverySetups2: setup2Data,
            currencyMultiplier: currMult,
          }).toFixed(2)
        );
      }

      if (g.returnAddress && (g.deliveryMode === "return" || g.deliveryMode === "both")) {
        const rMiles = calculateMilesDistance(
          input.hub.latitude,
          input.hub.longitude,
          g.returnAddress.latitude,
          g.returnAddress.longitude
        );
        miles += rMiles;
        returnFee = Number(
          determineDeliveryFee({
            miles: rMiles,
            totalQuantity: totalQty,
            deliverySetups1: setup1Data,
            deliverySetups2: setup2Data,
            currencyMultiplier: currMult,
          }).toFixed(2)
        );
      }

      rawPickTotal += pickFee;
      rawReturnTotal += returnFee;

      const effectiveGroupStatus = isOrderOnlyStatus ? null : g.groupStatus;
      const isReturnReady =
        effectiveGroupStatus === "Processed" || effectiveGroupStatus === "Delivered";

      const preparedSubs = g.subOrders.map((so) => {
        const { finalPrice, isSpecial } = determineSubOrderPrice({
          basePriceNgn: so.basePriceNgn,
          processingMultiplier: Number(g.processingRule.multiplier),
          quantity: so.quantity,
          currencyMultiplier: currMult,
        });
        if (isSpecial) {
          containsSpecial = true;
        } else {
          rawServiceTotal += Number(finalPrice.toFixed(2));
        }

        return {
          clothId: so.clothId,
          variantId: so.variantId ?? null,
          clothPartialServiceId: so.clothPartialServiceId ?? null,
          variantPartialServiceId: so.variantPartialServiceId ?? null,
          subOrderName: so.subOrderName,
          quantity: so.quantity,
          finalPrice: isSpecial ? null : Number(finalPrice.toFixed(2)),
          status: isOrderOnlyStatus ? null : (so.status ?? effectiveGroupStatus),
        };
      });

      return {
        id: `${input.id}-${String(idx + 1).padStart(3, "0")}`,
        deliveryMode: g.deliveryMode,
        processingRuleId: g.processingRule.id,
        processingRuleName: g.processingRule.name,
        pickAddressId: g.pickAddress?.id ?? null,
        pickLocation: g.pickAddress?.address ?? null,
        returnAddressId: g.returnAddress?.id ?? null,
        returnLocation: g.returnAddress?.address ?? null,
        miles: g.deliveryMode === "none" ? null : Number(miles.toFixed(2)),
        pickdeliveryfee: pickFee,
        returndeliveryfee: returnFee,
        groupNumber: idx + 1,
        pickdeliverycode: g.pickAddress ? sharedPickCode : null,
        returndeliverycode:
          g.returnAddress && isReturnReady
            ? `RET-${Math.random().toString(36).substring(2, 9).toUpperCase()}`
            : null,
        status: effectiveGroupStatus,
        subOrders: preparedSubs,
      };
    });

    let totalServiceAmount: number | null = containsSpecial ? null : Number(rawServiceTotal.toFixed(2));
    let totalPickFee = Number(rawPickTotal.toFixed(2));
    let totalReturnFee = Number(rawReturnTotal.toFixed(2));
    const totalAmount =
      containsSpecial || totalServiceAmount === null
        ? null
        : Number((totalServiceAmount + totalPickFee + totalReturnFee).toFixed(2));

    let discountAmount: number | null = containsSpecial ? null : 0;
    let discountRuleId: string | null = input.discountRule?.id ?? null;
    let discountRuleCode: string | null = input.discountRule?.code ?? null;

    if (!containsSpecial && input.discountRule && totalServiceAmount !== null) {
      const d = applyDiscountRule({
        discountType: input.discountRule.type,
        percentage: Number(input.discountRule.percentage),
        capInNgn: input.discountRule.capNaira ? Number(input.discountRule.capNaira) : null,
        currencyMultiplier: currMult,
        currentServicesTotal: totalServiceAmount,
        currentPickDeliveryTotal: totalPickFee,
        currentReturnDeliveryTotal: totalReturnFee,
      });
      const sumDisc = d.servicesDiscount + d.pickDeliveryDiscount + d.returnDeliveryDiscount;
      discountAmount = Number(sumDisc.toFixed(2));
      totalServiceAmount = Number((totalServiceAmount - d.servicesDiscount).toFixed(2));
      totalPickFee = Number((totalPickFee - d.pickDeliveryDiscount).toFixed(2));
      totalReturnFee = Number((totalReturnFee - d.returnDeliveryDiscount).toFixed(2));
    }

    const netamount =
      totalAmount !== null && discountAmount !== null
        ? Number((totalAmount - discountAmount).toFixed(2))
        : null;

    await prisma.order.create({
      data: {
        id: input.id,
        userId: input.user.id,
        phoneNumber: input.phoneNumber,
        currencyCode: input.currencyCode,
        totalAmount,
        totalserviceamount: totalServiceAmount,
        totalpickdeliveryfee: totalPickFee,
        totalreturndeliveryfee: totalReturnFee,
        discountAmount,
        netamount,
        discountRuleId,
        discountRuleCode,
        invoiceIssued: input.invoiceIssued,
        paymentDate: input.paymentDate ?? null,
        status: input.status,
        createdAt: input.createdAt,
        companyAddressId: input.hub.id,
        deliveryGroups: {
          create: preparedGroups.map((pg) => ({
            id: pg.id,
            deliveryMode: pg.deliveryMode,
            processingRuleId: pg.processingRuleId,
            processingRuleName: pg.processingRuleName,
            pickAddressId: pg.pickAddressId,
            pickLocation: pg.pickLocation,
            returnAddressId: pg.returnAddressId,
            returnLocation: pg.returnLocation,
            miles: pg.miles,
            pickdeliveryfee: pg.pickdeliveryfee,
            returndeliveryfee: pg.returndeliveryfee,
            groupNumber: pg.groupNumber,
            pickdeliverycode: pg.pickdeliverycode,
            returndeliverycode: pg.returndeliverycode,
            status: pg.status,
            subOrders: { create: pg.subOrders },
          })),
        },
      },
    });

    customerOrderCounts.set(input.user.id, (customerOrderCounts.get(input.user.id) ?? 0) + 1);
  }

  // ==========================================
  // 8. SEED ORDERS (All statuses, hubs, currencies, date spans)
  // ==========================================
  console.log("🧾 Seeding orders across all lifecycle statuses, hubs, and currencies...");

  // 1) Initiated — Standard priced (ready to edit/confirm)
  await seedOrder({
    id: "jidee-0001",
    user: customerA,
    phoneNumber: "+2348099887766",
    hub: hubIkoyi,
    currencyCode: ngn.code,
    status: "Initiated",
    discountRule: discountWelcome,
    createdAt: dateInCurrentMonth(0.95, 9),
    invoiceIssued: false,
    groups: [
      {
        deliveryMode: "both",
        processingRule: procStandard,
        pickAddress: addrAHome,
        returnAddress: addrAOffice,
        groupStatus: null,
        subOrders: [
          {
            clothId: clothNative.id,
            clothPartialServiceId: cpsNativeStarch.id,
            subOrderName: `${clothNative.name} (${cpsNativeStarch.name})`,
            quantity: 2,
            basePriceNgn: Number(cpsNativeStarch.price),
          },
          {
            clothId: clothSuit.id,
            variantId: variant2Piece.id,
            subOrderName: `${clothSuit.name} - ${variant2Piece.name}`,
            quantity: 1,
            basePriceNgn: Number(variant2Piece.price),
          },
        ],
      },
    ],
  });

  // 2) Initiated — Contains Special Order (null pricing)
  await seedOrder({
    id: "jidee-0002",
    user: customerA,
    phoneNumber: "+2348099887766",
    hub: hubIkoyi,
    currencyCode: ngn.code,
    status: "Initiated",
    createdAt: dateInCurrentMonth(0.9, 14),
    invoiceIssued: false,
    groups: [
      {
        deliveryMode: "none",
        processingRule: procExpress,
        groupStatus: null,
        subOrders: [
          {
            clothId: clothCouture.id,
            subOrderName: clothCouture.name,
            quantity: 1,
            basePriceNgn: null, // Special order
          },
          {
            clothId: clothSuit.id,
            variantId: variantTuxedo.id,
            subOrderName: `${clothSuit.name} - ${variantTuxedo.name}`,
            quantity: 1,
            basePriceNgn: null, // Special quote variant
          },
        ],
      },
    ],
  });

  // 3) Confirmed — Ready for customer payment & invoice issued
  await seedOrder({
    id: "chiom-0001",
    user: customerB,
    phoneNumber: "+2347065544332",
    hub: hubLekki,
    currencyCode: ngn.code,
    status: "Confirmed",
    discountRule: discountFreeShip,
    createdAt: dateInCurrentMonth(0.82, 11),
    invoiceIssued: true,
    groups: [
      {
        deliveryMode: "both",
        processingRule: procExpress,
        pickAddress: addrBHome,
        returnAddress: addrBHome,
        groupStatus: null,
        subOrders: [
          {
            clothId: clothDress.id,
            variantId: variantShortDress.id,
            variantPartialServiceId: vpsSequins.id,
            subOrderName: `${clothDress.name} - ${variantShortDress.name} (${vpsSequins.name})`,
            quantity: 2,
            basePriceNgn: Number(vpsSequins.price),
          },
          {
            clothId: clothShirt.id,
            subOrderName: clothShirt.name,
            quantity: 4,
            basePriceNgn: Number(clothShirt.basePrice),
          },
        ],
      },
    ],
  });

  // 4) Paid — ORDER-LEVEL ONLY (group & subOrder statuses remain null!)
  const dPaidNgn = dateInCurrentMonth(0.75, 10);
  await seedOrder({
    id: "jidee-0003",
    user: customerA,
    phoneNumber: "+2348099887766",
    hub: hubIkoyi,
    currencyCode: ngn.code,
    status: "Paid",
    createdAt: dPaidNgn,
    paymentDate: addHours(dPaidNgn, 1),
    invoiceIssued: true,
    groups: [
      {
        deliveryMode: "pick",
        processingRule: procSameDay,
        pickAddress: addrAOffice,
        groupStatus: null, // Strictly null for Paid
        subOrders: [
          {
            clothId: clothSuit.id,
            variantId: variant3Piece.id,
            variantPartialServiceId: vpsSuitStain.id,
            subOrderName: `${clothSuit.name} - ${variant3Piece.name} (${vpsSuitStain.name})`,
            quantity: 1,
            basePriceNgn: Number(vpsSuitStain.price),
            status: null,
          },
        ],
      },
    ],
  });

  // 5) Paid — USD multi-currency order for Customer A (tests spentByCurrency!)
  const dPaidUsd = dateInCurrentMonth(0.7, 15);
  await seedOrder({
    id: "jidee-0004",
    user: customerA,
    phoneNumber: "+2348099887766",
    hub: hubIkoyi,
    currencyCode: usd.code,
    status: "Paid",
    discountRule: discountServices,
    createdAt: dPaidUsd,
    paymentDate: addHours(dPaidUsd, 2),
    invoiceIssued: true,
    groups: [
      {
        deliveryMode: "return",
        processingRule: procExpress,
        returnAddress: addrAHome,
        groupStatus: null, // Strictly null for Paid
        subOrders: [
          {
            clothId: clothLeather.id,
            variantId: variantLeatherJacket.id,
            variantPartialServiceId: vpsLeatherRestore.id,
            subOrderName: `${clothLeather.name} - ${variantLeatherJacket.name} (${vpsLeatherRestore.name})`,
            quantity: 2,
            basePriceNgn: Number(vpsLeatherRestore.price),
            status: null,
          },
          {
            clothId: clothDuvet.id,
            subOrderName: clothDuvet.name,
            quantity: 1,
            basePriceNgn: Number(clothDuvet.basePrice),
            status: null,
          },
        ],
      },
    ],
  });

  // 6) Processing — Single group actively washing/pressing
  const dProc1 = dateInCurrentMonth(0.58, 9);
  await seedOrder({
    id: "chiom-0002",
    user: customerB,
    phoneNumber: "+2347065544332",
    hub: hubLekki,
    currencyCode: ngn.code,
    status: "Processing",
    createdAt: dProc1,
    paymentDate: addHours(dProc1, 1),
    invoiceIssued: true,
    groups: [
      {
        deliveryMode: "both",
        processingRule: procStandard,
        pickAddress: addrBHome,
        returnAddress: addrBStudio,
        groupStatus: "Processing",
        subOrders: [
          {
            clothId: clothDuvet.id,
            clothPartialServiceId: cpsDuvetAllergen.id,
            subOrderName: `${clothDuvet.name} (${cpsDuvetAllergen.name})`,
            quantity: 2,
            basePriceNgn: Number(cpsDuvetAllergen.price),
            status: "Processing",
          },
          {
            clothId: clothDress.id,
            variantId: variantLongDress.id,
            subOrderName: `${clothDress.name} - ${variantLongDress.name}`,
            quantity: 1,
            basePriceNgn: Number(variantLongDress.price),
            status: "Processing",
          },
        ],
      },
    ],
  });

  // 7) Processing — MULTI-GROUP MIXED RANK (Group 1 Processed + RET code, Group 2 Processing -> Order inherits Processing)
  const dProc2 = dateInCurrentMonth(0.5, 13);
  await seedOrder({
    id: "ibrah-0001",
    user: customerC,
    phoneNumber: "+2348033221100",
    hub: hubAbuja,
    currencyCode: ngn.code,
    status: "Processing",
    discountRule: discountWelcome,
    createdAt: dProc2,
    paymentDate: addHours(dProc2, 1),
    invoiceIssued: true,
    groups: [
      {
        deliveryMode: "return",
        processingRule: procSameDay,
        returnAddress: addrCHome,
        groupStatus: "Processed",
        subOrders: [
          {
            clothId: clothNative.id,
            clothPartialServiceId: cpsNativeEmbroidery.id,
            subOrderName: `${clothNative.name} (${cpsNativeEmbroidery.name})`,
            quantity: 2,
            basePriceNgn: Number(cpsNativeEmbroidery.price),
            status: "Processed",
          },
        ],
      },
      {
        deliveryMode: "both",
        processingRule: procStandard,
        pickAddress: addrCHome,
        returnAddress: addrCHome,
        groupStatus: "Processing",
        subOrders: [
          {
            clothId: clothShirt.id,
            clothPartialServiceId: cpsShirtPressOnly.id,
            subOrderName: `${clothShirt.name} (${cpsShirtPressOnly.name})`,
            quantity: 6,
            basePriceNgn: Number(cpsShirtPressOnly.price),
            status: "Processing",
          },
          {
            clothId: clothSuit.id,
            variantId: variant2Piece.id,
            subOrderName: `${clothSuit.name} - ${variant2Piece.name}`,
            quantity: 1,
            basePriceNgn: Number(variant2Piece.price),
            status: "Delivered",
          },
        ],
      },
    ],
  });

  // 8) Processed — Awaiting dispatch with RET code generated
  const dProcessed = dateInCurrentMonth(0.42, 10);
  await seedOrder({
    id: "amaka-0001",
    user: customerD,
    phoneNumber: "+2348123456789",
    hub: hubIkoyi,
    currencyCode: ngn.code,
    status: "Processed",
    createdAt: dProcessed,
    paymentDate: addHours(dProcessed, 1),
    invoiceIssued: true,
    groups: [
      {
        deliveryMode: "both",
        processingRule: procExpress,
        pickAddress: addrDHome,
        returnAddress: addrDHome,
        groupStatus: "Processed",
        subOrders: [
          {
            clothId: clothDress.id,
            variantId: variantLongDress.id,
            subOrderName: `${clothDress.name} - ${variantLongDress.name}`,
            quantity: 2,
            basePriceNgn: Number(variantLongDress.price),
            status: "Processed",
          },
        ],
      },
    ],
  });

  // 9) Delivered — Current month, Ikoyi, NGN
  const dDel1 = dateInCurrentMonth(0.3, 12);
  await seedOrder({
    id: "amaka-0002",
    user: customerD,
    phoneNumber: "+2348123456789",
    hub: hubIkoyi,
    currencyCode: ngn.code,
    status: "Delivered",
    discountRule: discountWelcome,
    createdAt: dDel1,
    paymentDate: addHours(dDel1, 1),
    invoiceIssued: true,
    groups: [
      {
        deliveryMode: "both",
        processingRule: procStandard,
        pickAddress: addrDHome,
        returnAddress: addrDHome,
        groupStatus: "Delivered",
        subOrders: [
          {
            clothId: clothSuit.id,
            variantId: variant3Piece.id,
            subOrderName: `${clothSuit.name} - ${variant3Piece.name}`,
            quantity: 2,
            basePriceNgn: Number(variant3Piece.price),
            status: "Delivered",
          },
          {
            clothId: clothShirt.id,
            subOrderName: clothShirt.name,
            quantity: 5,
            basePriceNgn: Number(clothShirt.basePrice),
            status: "Delivered",
          },
        ],
      },
    ],
  });

  // 10) Delivered — Current month, Lekki, NGN
  const dDel2 = dateInCurrentMonth(0.2, 9);
  await seedOrder({
    id: "chiom-0003",
    user: customerB,
    phoneNumber: "+2347065544332",
    hub: hubLekki,
    currencyCode: ngn.code,
    status: "Delivered",
    discountRule: discountFreeShip,
    createdAt: dDel2,
    paymentDate: addHours(dDel2, 2),
    invoiceIssued: true,
    groups: [
      {
        deliveryMode: "return",
        processingRule: procSameDay,
        returnAddress: addrBHome,
        groupStatus: "Delivered",
        subOrders: [
          {
            clothId: clothNative.id,
            subOrderName: clothNative.name,
            quantity: 3,
            basePriceNgn: Number(clothNative.basePrice),
            status: "Delivered",
          },
        ],
      },
    ],
  });

  // 11) Delivered — Current month, Abuja, GBP (multi-currency test!)
  const dDelGbp = dateInCurrentMonth(0.15, 16);
  await seedOrder({
    id: "ibrah-0002",
    user: customerC,
    phoneNumber: "+2348033221100",
    hub: hubAbuja,
    currencyCode: gbp.code,
    status: "Delivered",
    discountRule: discountServices,
    createdAt: dDelGbp,
    paymentDate: addHours(dDelGbp, 1),
    invoiceIssued: true,
    groups: [
      {
        deliveryMode: "both",
        processingRule: procExpress,
        pickAddress: addrCHome,
        returnAddress: addrCHome,
        groupStatus: "Delivered",
        subOrders: [
          {
            clothId: clothSuit.id,
            variantId: variant3Piece.id,
            subOrderName: `${clothSuit.name} - ${variant3Piece.name}`,
            quantity: 3,
            basePriceNgn: Number(variant3Piece.price),
            status: "Delivered",
          },
        ],
      },
    ],
  });

  // 12) Canceled — Zero income, null group/sub statuses
  await seedOrder({
    id: "amaka-0003",
    user: customerD,
    phoneNumber: "+2348123456789",
    hub: hubIkoyi,
    currencyCode: ngn.code,
    status: "Canceled",
    createdAt: dateInCurrentMonth(0.25, 11),
    paymentDate: null,
    invoiceIssued: false,
    groups: [
      {
        deliveryMode: "pick",
        processingRule: procStandard,
        pickAddress: addrDHome,
        groupStatus: null,
        subOrders: [
          {
            clothId: clothDuvet.id,
            subOrderName: clothDuvet.name,
            quantity: 1,
            basePriceNgn: Number(clothDuvet.basePrice),
            status: null,
          },
        ],
      },
    ],
  });

  // 13) Historical Delivered — Last Month (NGN, Ikoyi)
  const dLastMonth = dateInPastMonth(1, 14, 10);
  await seedOrder({
    id: "jidee-0005",
    user: customerA,
    phoneNumber: "+2348099887766",
    hub: hubIkoyi,
    currencyCode: ngn.code,
    status: "Delivered",
    createdAt: dLastMonth,
    paymentDate: addHours(dLastMonth, 1),
    invoiceIssued: true,
    groups: [
      {
        deliveryMode: "both",
        processingRule: procExpress,
        pickAddress: addrAHome,
        returnAddress: addrAHome,
        groupStatus: "Delivered",
        subOrders: [
          {
            clothId: clothNative.id,
            subOrderName: clothNative.name,
            quantity: 2,
            basePriceNgn: Number(clothNative.basePrice),
            status: "Delivered",
          },
        ],
      },
    ],
  });

  // 14) Historical Delivered — 2 Months Ago (USD, Lekki)
  const dTwoMonthsAgo = dateInPastMonth(2, 20, 14);
  await seedOrder({
    id: "chiom-0004",
    user: customerB,
    phoneNumber: "+2347065544332",
    hub: hubLekki,
    currencyCode: usd.code,
    status: "Delivered",
    createdAt: dTwoMonthsAgo,
    paymentDate: addHours(dTwoMonthsAgo, 1),
    invoiceIssued: true,
    groups: [
      {
        deliveryMode: "both",
        processingRule: procStandard,
        pickAddress: addrBHome,
        returnAddress: addrBHome,
        groupStatus: "Delivered",
        subOrders: [
          {
            clothId: clothDress.id,
            variantId: variantLongDress.id,
            subOrderName: `${clothDress.name} - ${variantLongDress.name}`,
            quantity: 2,
            basePriceNgn: Number(variantLongDress.price),
            status: "Delivered",
          },
        ],
      },
    ],
  });

  // ==========================================
  // 9. COUNTERS (Synced to actual seeded orders)
  // ==========================================
  console.log("🔢 Syncing customer order sequences and counters...");
  const prefixPairs = [
    { user: customerA, prefix: "jidee" },
    { user: customerB, prefix: "chiom" },
    { user: customerC, prefix: "ibrah" },
    { user: customerD, prefix: "amaka" },
  ];
  for (const { user, prefix } of prefixPairs) {
    const count = customerOrderCounts.get(user.id) ?? 0;
    await prisma.customerOrderSequence.create({
      data: { customerPrefix: prefix, lastOrderNumber: count },
    });
    await prisma.orderNumberCounter.create({
      data: { customerId: user.id, currentNthOrder: count },
    });
  }

  // ==========================================
  // 10. EXPENSES (Multi-hub, Multi-currency, Multi-month)
  // ==========================================
  console.log("💸 Seeding operational expenses...");
  await prisma.expense.createMany({
    data: [
      // Current month
      {
        companyAddressId: hubIkoyi.id,
        currencyCode: "NGN",
        Amount: 45000.0,
        category: "Generator Diesel Refill",
        creator: adminIkoyi.name,
        approvedBy: "superadmin",
        createdAt: dateInCurrentMonth(0.25, 8),
      },
      {
        companyAddressId: hubIkoyi.id,
        currencyCode: "NGN",
        Amount: 18500.0,
        category: "Premium Detergents & Starch Restock",
        creator: adminLagosMulti.name,
        approvedBy: null,
        createdAt: dateInCurrentMonth(0.65, 11),
      },
      {
        companyAddressId: hubIkoyi.id,
        currencyCode: "USD",
        Amount: 12.5,
        category: "Imported Stain Removal Solvent",
        creator: superAdmin.name,
        approvedBy: "superadmin",
        createdAt: dateInCurrentMonth(0.55, 14),
      },
      {
        companyAddressId: hubLekki.id,
        currencyCode: "NGN",
        Amount: 32000.0,
        category: "Steam Iron Boiler Maintenance",
        creator: adminLagosMulti.name,
        approvedBy: "superadmin",
        createdAt: dateInCurrentMonth(0.4, 10),
      },
      {
        companyAddressId: hubAbuja.id,
        currencyCode: "NGN",
        Amount: 27000.0,
        category: "Delivery Van Fuel & Toll",
        creator: adminAbujaReadOnly.name,
        approvedBy: null,
        createdAt: dateInCurrentMonth(0.35, 13),
      },
      {
        companyAddressId: hubAbuja.id,
        currencyCode: "GBP",
        Amount: 8.0,
        category: "Garment Covers & Packaging Bags",
        creator: superAdmin.name,
        approvedBy: "superadmin",
        createdAt: dateInCurrentMonth(0.2, 16),
      },
      // Previous months (for date-range filtering)
      {
        companyAddressId: hubIkoyi.id,
        currencyCode: "NGN",
        Amount: 60000.0,
        category: "Commercial Washer Belt Replacement",
        creator: adminIkoyi.name,
        approvedBy: "superadmin",
        createdAt: dateInPastMonth(1, 10, 12),
      },
      {
        companyAddressId: hubLekki.id,
        currencyCode: "USD",
        Amount: 25.0,
        category: "Software & SMS Alert Subscription",
        creator: superAdmin.name,
        approvedBy: "superadmin",
        createdAt: dateInPastMonth(2, 18, 9),
      },
    ],
  });

  // ==========================================
  // 11. ADMIN LOGS & NOTIFICATIONS
  // ==========================================
  console.log("🔔 Seeding admin logs and notifications...");
  await prisma.adminLog.createMany({
    data: [
      {
        adminId: adminIkoyi.id,
        adminName: adminIkoyi.name,
        orderId: "jidee-0003",
        action: "INVOICE_SENT",
        targetId: "jidee-0003",
        details: "Invoice dispatched to jide@example.com after order verification.",
        createdAt: dPaidNgn,
      },
      {
        adminId: adminLagosMulti.id,
        adminName: adminLagosMulti.name,
        orderId: "chiom-0002",
        action: "STATUS_UPDATE",
        targetId: "chiom-0002-001",
        details: "Updated [deliveryGroup:chiom-0002-001] with [direction=next, explicitStatus=Processing]",
        createdAt: addHours(dProc1, 2),
      },
      {
        adminId: superAdmin.id,
        adminName: superAdmin.name,
        orderId: "ibrah-0001",
        action: "STATUS_UPDATE",
        targetId: "ibrah-0001-001",
        details: "Express group marked Processed; return delivery code generated.",
        createdAt: addHours(dProc2, 5),
      },
      {
        adminId: adminIkoyi.id,
        adminName: adminIkoyi.name,
        orderId: "amaka-0003",
        action: "STATUS_UPDATE",
        targetId: "amaka-0003",
        details: "Order canceled per customer request before pickup.",
        createdAt: dateInCurrentMonth(0.27, 13),
      },
    ],
  });

  await prisma.companyNotification.createMany({
    data: [
      {
        title: "Special Attention Order Logged",
        message: "Order jidee-0002 contains custom quote items requiring manual pricing.",
        type: "special_order",
        orderId: "jidee-0002",
        companyAddressId: hubIkoyi.id,
        read: false,
      },
      {
        title: "New Paid Order Pending Start",
        message: "Order jidee-0003 is Paid and awaiting workshop processing.",
        type: "new_order",
        orderId: "jidee-0003",
        companyAddressId: hubIkoyi.id,
        read: false,
      },
      {
        title: "Express Dispatch Ready",
        message: "Order amaka-0001 has been Processed and awaits return dispatch.",
        type: "order_status",
        orderId: "amaka-0001",
        companyAddressId: hubIkoyi.id,
        read: true,
      },
      {
        title: "New Order Assigned to Lekki Hub",
        message: "Order chiom-0001 confirmed with FREESHIP promo applied.",
        type: "new_order",
        orderId: "chiom-0001",
        companyAddressId: hubLekki.id,
        read: false,
      },
      {
        title: "Multi-Group Order In Progress",
        message: "Order ibrah-0001 Group 1 is Processed; Group 2 still Processing.",
        type: "order_status",
        orderId: "ibrah-0001",
        companyAddressId: hubAbuja.id,
        read: false,
      },
    ],
  });

  await prisma.notification.createMany({
    data: [
      {
        userId: customerA.id,
        title: "Special Order Under Review",
        message: "Your bridal gown & tuxedo order (jidee-0002) is awaiting custom pricing.",
        type: "special_order",
        orderId: "jidee-0002",
        read: false,
      },
      {
        userId: customerA.id,
        title: "Payment Received",
        message: "We received payment for order jidee-0003. Processing will begin shortly.",
        type: "ORDER_UPDATE",
        orderId: "jidee-0003",
        read: true,
      },
      {
        userId: customerB.id,
        title: "Order Confirmed — Ready for Payment",
        message: "Your order chiom-0001 is confirmed. Open order details to pay and download your invoice.",
        type: "ORDER_UPDATE",
        orderId: "chiom-0001",
        read: false,
      },
      {
        userId: customerC.id,
        title: "Partial Order Ready",
        message: "Part of your order ibrah-0001 is processed; remaining garments are still in care.",
        type: "ORDER_UPDATE",
        orderId: "ibrah-0001",
        read: false,
      },
      {
        userId: customerD.id,
        title: "Ready for Return Delivery",
        message: "Order amaka-0001 has finished processing and is awaiting dispatch.",
        type: "ORDER_UPDATE",
        orderId: "amaka-0001",
        read: false,
      },
      {
        userId: superAdmin.id,
        title: "Pending Admin Approval Request",
        message: `${pendingAdmin.email} is awaiting workplace and scope assignment.`,
        type: "admin_request",
        read: false,
      },
    ],
  });

  console.log("✅ Seed summary:");
  console.log("   • Password for all accounts: securePassword123");
  console.log("   • Superadmin: superadmin@laundryapp.com");
  console.log("   • Admins: ikoyi.manager@laundryapp.com | lagos.manager@laundryapp.com | abuja.clerk@laundryapp.com | pending.admin@laundryapp.com (unapproved)");
  console.log("   • Customers: jide@example.com | chioma@example.com | ibrahim@example.com | amaka@example.com | seyi.unverified@example.com (unverified)");
  console.log(`   • Hubs: 3 active (Ikoyi, Lekki, Abuja) + 1 inactive (Yaba: ${hubYabaInactive.id})`);
  console.log("   • Orders: 14 orders covering Initiated (incl. special), Confirmed, Paid (order-only null sub-statuses), Processing (incl. mixed-rank multi-group), Processed, Delivered, Canceled — across NGN, USD, GBP & 3 months");
  console.log("   • Expenses: 8 operational expenses across Ikoyi, Lekki, Abuja in NGN, USD, GBP");
  console.log("🏁 Database seeding execution successfully finalized!");
}

main()
  .catch((e) => {
    console.error("❌ Exception captured during seeding pipeline execution:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });