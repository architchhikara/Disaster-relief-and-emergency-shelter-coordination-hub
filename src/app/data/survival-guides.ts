export type GuideLanguage = 'en' | 'pt' | 'es' | 'fr' | 'hi';

export interface GuideLocalizedContent {
  title: string;
  subtitle: string;
  summary: string;
  steps: string[];
  criticalWarning: string;
}

export interface SurvivalGuide {
  id: string;
  hazard: 'CHILD_SHELTER' | 'FLOOD' | 'EARTHQUAKE' | 'HEATWAVE';
  gcsObjectPath: string;
  standardKb: number;
  lowBandwidthKb: number;
  imageUrl: string | null;
  imageAlt: string;
  sourceUrl?: string;
  sourceLabel?: string;
  translations: Record<GuideLanguage, GuideLocalizedContent>;
}

export const GUIDE_LANGUAGES: { code: GuideLanguage; label: string }[] = [
  { code: 'en', label: 'English' },
  { code: 'pt', label: 'Português' },
  { code: 'es', label: 'Español' },
  { code: 'fr', label: 'Français' },
  { code: 'hi', label: 'हिन्दी' },
];

export const SURVIVAL_GUIDES: SurvivalGuide[] = [
  {
    id: 'guide-unicef-g20-shelter',
    hazard: 'CHILD_SHELTER',
    gcsObjectPath: 'gs://havengrid-guides/guides/unicef-g20-gtrrd-child-shelter-v2.html.gz',
    standardKb: 18,
    lowBandwidthKb: 6,
    imageUrl: null,
    imageAlt: 'Child and adolescent-centered shelter protection schematic',
    sourceUrl: 'https://www.unicef.org/brazil/media/31931/file/gtrrd-g20_en_v2.pdf.pdf',
    sourceLabel: 'UNICEF Brazil · G20 DRR (GTRRD) Official PDF',
    translations: {
      en: {
        title: 'Child & Adolescent-Centered Emergency Shelter (UNICEF / G20 DRR)',
        subtitle: 'Safe collective spaces, gender-responsive WASH, MHPSS & family unity',
        summary:
          'Aligned with the UNICEF Brazil & SEDEC G20 DRR Working Group (GTRRD) guidelines: shelters must safeguard minors, prevent family separation, and protect adolescent girls from violence and hygiene exclusion.',
        steps: [
          'Establish a supervised Child-Friendly Space (CFS) for structured play, learning continuity, and emotional routine.',
          'Provide segregated, well-lit, lockable WASH facilities and menstrual dignity kits for women and adolescent girls.',
          'Keep family units together during intake and immediately register unaccompanied minors with Child Protection social workers.',
          'Guarantee accessible ramps, visual/audio early warnings, and MHPSS psychosocial first aid for children with disabilities.',
        ],
        criticalWarning:
          'Never house unaccompanied minors with unrelated adults; escalate immediately via the Child Protection & Reunification Desk.',
      },
      pt: {
        title: 'Abrigos de Emergência Centrados em Crianças e Adolescentes (UNICEF / G20)',
        subtitle: 'Espaços Amigos da Criança, WASH seguro, MHPSS e unidade familiar',
        summary:
          'Alinhado às diretrizes do UNICEF Brasil e SEDEC no GT de Redução de Riscos de Desastres do G20 (GTRRD): abrigos devem proteger menores, evitar separação familiar e atender às necessidades específicas de meninas.',
        steps: [
          'Instale Espaços Amigos da Criança (EAC) supervisionados com atividades lúdicas, apoio pedagógico e rotina segura.',
          'Garanta banheiros separados, iluminados e com trancas, além de kits de dignidade menstrual para mulheres e meninas.',
          'Mantenha as famílias unidas no acolhimento e acione imediatamente o Conselho Tutelar para menores desacompanhados.',
          'Assegure acessibilidade física e comunicacional, alertas inclusivos e apoio psicossocial (MHPSS) para crianças com deficiência.',
        ],
        criticalWarning:
          'Nunca aloje crianças desacompanhadas com adultos sem vínculo; acione imediatamente a rede de Proteção à Criança.',
      },
      es: {
        title: 'Refugios Centrados en la Niñez y Adolescencia (UNICEF / G20 RRD)',
        subtitle: 'Espacios Amigos de la Niñez, WASH seguro, apoyo psicosocial y unidad familiar',
        summary:
          'Basado en las directrices de UNICEF Brasil y el G20 RRD (GTRRD): los albergues deben proteger el bienestar emocional, educativo y sanitario de niños, niñas y adolescentes.',
        steps: [
          'Habilite un Espacio Amigo de la Niñez supervisado para juego seguro, continuidad escolar y estabilidad emocional.',
          'Disponga sanitarios separados, iluminados y con cerrojo, junto con kits de higiene menstrual para adolescentes.',
          'Preserve la unidad familiar en el registro y derive de inmediato a menores no acompañados a protección infantil.',
          'Asegure accesibilidad para niños con discapacidad, alertas inclusivas y primeros auxilios psicológicos (MHPSS).',
        ],
        criticalWarning:
          'Nunca aloje a menores no acompañados junto a adultos desconocidos; active de inmediato la línea de reunificación familiar.',
      },
      fr: {
        title: 'Abris d’Urgence Centrés sur les Enfants et Adolescents (UNICEF / G20)',
        subtitle: 'Espaces Amis des Enfants, WASH sûr, soutien psychosocial et unité familiale',
        summary:
          'Conforme aux lignes directrices UNICEF Brésil / G20 RRC (GTRRD) : les abris doivent protéger les mineurs, maintenir les familles unies et répondre aux besoins des adolescentes.',
        steps: [
          'Aménagez un Espace Ami des Enfants supervisé favorisant le jeu, la continuité éducative et le retour à la routine.',
          'Offrez des sanitaires séparés, éclairés et verrouillables ainsi que des kits d’hygiène menstruelle.',
          'Maintenez les familles ensemble et enregistrez immédiatement tout mineur non accompagné auprès de la protection de l’enfance.',
          'Garantissez l’accessibilité pour les enfants handicapés, des alertes inclusives et un soutien psychosocial (SMSPS).',
        ],
        criticalWarning:
          'Ne logez jamais un mineur non accompagné avec des adultes non apparentés ; alertez immédiatement le bureau de protection.',
      },
      hi: {
        title: 'बाल एवं किशोर-केंद्रित आपातकालीन आश्रय (UNICEF / G20 DRR)',
        subtitle: 'चाइल्ड-फ्रेंडली स्पेस, सुरक्षित WASH, मानसिक सहायता और परिवार एकता',
        summary:
          'UNICEF ब्राज़ील और G20 DRR (GTRRD) दिशानिर्देशों के अनुसार आश्रयों में बच्चों की सुरक्षा, परिवार की एकता और किशोरियों की स्वच्छता व गोपनीयता सर्वोच्च प्राथमिकता है।',
        steps: [
          'खेल, शिक्षा की निरंतरता और सुरक्षित दिनचर्या के लिए पर्यवेक्षित चाइल्ड-फ्रेंडली स्पेस (CFS) स्थापित करें।',
          'महिलाओं और किशोरियों के लिए अलग, रोशन, ताले वाले शौचालय और मासिक धर्म स्वच्छता किट सुनिश्चित करें।',
          'परिवारों को एक साथ रखें और अकेले मिले बच्चों को तुरंत बाल संरक्षण व पुनर्मिलन डेस्क पर पंजीकृत करें।',
          'दिव्यांग बच्चों के लिए सुगम रैंप, समावेशी चेतावनी और मनोसामाजिक प्राथमिक सहायता (MHPSS) प्रदान करें।',
        ],
        criticalWarning:
          'अकेले बच्चों को अनजान वयस्कों के साथ कभी न ठहराएँ; तुरंत बाल संरक्षण हेल्पलाइन पर सूचित करें।',
      },
    },
  },
  {
    id: 'guide-flood',
    hazard: 'FLOOD',
    gcsObjectPath: 'gs://havengrid-guides/guides/flood-evacuation-v4.html.gz',
    standardKb: 148,
    lowBandwidthKb: 6,
    imageUrl: '/src/assets/images/guide_flood_evacuation_1797249183514.jpg',
    imageAlt:
      'Civic illustration of residents ascending stairs to higher ground away from rising floodwater',
    translations: {
      en: {
        title: 'Flash Flood & Landslide Early Evacuation',
        subtitle: 'Immediate high-ground movement, inclusive early warnings & utility shutoff',
        summary:
          'Act on multi-hazard early warnings before roadways or hillsides destabilize. Six inches of moving water can knock down an adult or child.',
        steps: [
          'Evacuate early with children and elders to verified upland shelters (Northridge or Central Uplands).',
          'Shut off main electrical breaker and natural gas valve only if dry and safe to reach.',
          'Carry waterproof pack with child ID bracelets, medications, 3-day potable water, and battery radio.',
          'Avoid steep mudslide slopes, stalled underpasses, and moving floodwater completely.',
        ],
        criticalWarning:
          'Never touch downed power lines or wet electrical panels; call 311 for swift-water and landslide rescue.',
      },
      pt: {
        title: 'Evacuação Preventiva em Enchentes e Deslizamentos',
        subtitle: 'Deslocamento para áreas altas, alertas precoces inclusivos e corte de energia',
        summary:
          'Aja imediatamente ao receber alertas precoces antes que vias alaguem ou encostas cedam. Quinze centímetros de correnteza derrubam um adulto ou criança.',
        steps: [
          'Evacue com antecedência levando crianças e idosos para abrigos em áreas elevadas (Northridge ou Central Uplands).',
          'Desligue o disjuntor elétrico e o registro de gás somente se o local estiver seco e seguro.',
          'Leve mochila impermeável com identificação das crianças, remédios, água potável e rádio a pilha.',
          'Nunca atravesse áreas alagadas nem permaneça próximo a encostas com risco de deslizamento.',
        ],
        criticalWarning:
          'Nunca toque em fios caídos ou quadros elétricos molhados; ligue 311 para resgate.',
      },
      es: {
        title: 'Evacuación Temprana por Inundaciones y Deslizamientos',
        subtitle: 'Traslado a zonas altas, alertas tempranas inclusivas y corte de servicios',
        summary:
          'Actúe ante las alertas tempranas antes de que se inunden calles o cedan laderas. Quince centímetros de corriente pueden derribar a un adulto o niño.',
        steps: [
          'Evacúe temprano con niños y mayores hacia refugios en zonas altas (Northridge o Central Uplands).',
          'Corte el interruptor eléctrico y la válvula de gas solo si el área está seca.',
          'Lleve bolsa impermeable con identificación infantil, medicamentos, agua potable y radio.',
          'No camine ni conduzca por corrientes de agua ni cerca de laderas inestables.',
        ],
        criticalWarning:
          'Nunca toque cables caídos ni paneles eléctricos mojados; llame al 311 para rescate.',
      },
      fr: {
        title: 'Évacuation Précoce : Crues Éclairs et Glissements de Terrain',
        subtitle: 'Repli vers les hauteurs, alertes précoces inclusives et coupure réseaux',
        summary:
          'Réagissez dès les alertes précoces avant la submersion des routes ou les glissements de terrain. Quinze centimètres d’eau en mouvement suffisent à emporter un enfant.',
        steps: [
          'Évacuez tôt avec enfants et aînés vers les abris en hauteur (Northridge ou Central Uplands).',
          'Coupez le disjoncteur principal et le gaz uniquement si la zone est sèche.',
          'Emportez un sac étanche avec identification des enfants, médicaments, eau potable et radio.',
          'Évitez les pentes instables, passages souterrains et routes inondées.',
        ],
        criticalWarning:
          'Ne touchez jamais de câbles électriques tombés ; appelez le 311 pour un secours nautique.',
      },
      hi: {
        title: 'अचानक बाढ़ और भूस्खलन से पूर्व निकासी',
        subtitle: 'तुरंत ऊँचे स्थान पर जाएँ और प्रारंभिक चेतावनी का पालन करें',
        summary:
          'सड़कें डूबने या पहाड़ी खिसकने से पहले प्रारंभिक चेतावनी मिलते ही तुरंत सुरक्षित स्थान पर जाएँ। छह इंच बहता पानी भी किसी को गिरा सकता है।',
        steps: [
          'बच्चों और बुजुर्गों के साथ समय रहते ऊँचे क्षेत्र के आश्रय (Northridge या Central Uplands) पहुँचें।',
          'यदि स्थान सूखा और सुरक्षित हो, तभी मुख्य बिजली स्विच और गैस वाल्व बंद करें।',
          'वाटरप्रूफ बैग में बच्चों के पहचान पत्र, दवाइयाँ, पीने का पानी और बैटरी रेडियो रखें।',
          'बहते बाढ़ के पानी, अंडरपास और फिसलन वाली ढलानों से पूरी तरह दूर रहें।',
        ],
        criticalWarning:
          'गिरे हुए बिजली के तारों या गीले पैनल को न छुएँ; बचाव के लिए 311 पर कॉल करें।',
      },
    },
  },
  {
    id: 'guide-earthquake',
    hazard: 'EARTHQUAKE',
    gcsObjectPath: 'gs://havengrid-guides/guides/earthquake-drop-cover-v4.html.gz',
    standardKb: 136,
    lowBandwidthKb: 5,
    imageUrl: '/src/assets/images/guide_earthquake_safety_1797249183301.jpg',
    imageAlt:
      'Civic illustration of two people performing Drop, Cover, and Hold On beneath a sturdy wooden table away from glass windows',
    translations: {
      en: {
        title: 'Earthquake Drop, Cover & School/Home Triage',
        subtitle: 'Indoor structural protection and aftershock preparedness',
        summary:
          'Stay indoors until shaking stops completely. Guide children calmly under sturdy tables away from windows and falling masonry.',
        steps: [
          'DROP to hands and knees immediately to avoid being thrown by lateral ground motion.',
          'COVER head and neck beneath a sturdy table away from exterior glass and overhead fixtures.',
          'HOLD ON until shaking subsides, then wait 60 seconds before inspecting exits for debris.',
          'Check for gas odor before using flames; evacuate to open staging parks and keep family groups intact.',
        ],
        criticalWarning:
          'Expect strong aftershocks within minutes to hours; avoid damaged stairwells and elevators.',
      },
      pt: {
        title: 'Terremoto: Abaixar, Proteger e Segurar',
        subtitle: 'Proteção interna em residências e escolas durante tremores e réplicas',
        summary:
          'Permaneça em local protegido até o tremor parar. Oriente crianças com calma para baixo de mesas resistentes, longe de vidros.',
        steps: [
          'ABAIXE-SE sobre mãos e joelhos imediatamente para evitar quedas.',
          'PROTEJA a cabeça e o pescoço sob uma mesa firme, longe de janelas e estantes.',
          'SEGURE-SE até o tremor cessar e aguarde 60 segundos antes de verificar as saídas.',
          'Verifique cheiro de gás antes de acender chamas e evacue mantendo as famílias reunidas.',
        ],
        criticalWarning:
          'Espere réplicas fortes em minutos ou horas; não utilize elevadores nem escadas danificadas.',
      },
      es: {
        title: 'Terremoto: Agacharse, Cubrirse y Sujetarse',
        subtitle: 'Protección interior y protocolo escolar/familiar ante réplicas',
        summary:
          'Permanezca dentro hasta que termine el temblor. Guíe con calma a los niños bajo mesas firmes lejos de ventanas.',
        steps: [
          'AGÁCHESE sobre manos y rodillas de inmediato para evitar caídas bruscas.',
          'CÚBRASE la cabeza y el cuello debajo de una mesa resistente lejos de ventanas.',
          'SUJÉTESE hasta que cese el movimiento y espere 60 segundos antes de revisar salidas.',
          'Verifique si hay olor a gas; evacúe manteniendo a la familia unida.',
        ],
        criticalWarning:
          'Espere réplicas fuertes en minutos u horas; no utilice ascensores ni escaleras dañadas.',
      },
      fr: {
        title: 'Séisme : Se Baisser, S’abriter, Se Tenir',
        subtitle: 'Protection intérieure et conduite face aux répliques',
        summary:
          'Restez à l’intérieur jusqu’à l’arrêt complet des secousses et guidez calmement les enfants sous des tables solides.',
        steps: [
          'BAISSEZ-VOUS immédiatement à quatre pattes pour éviter d’être projeté.',
          'ABRITEZ votre tête et votre cou sous une table solide loin des fenêtres.',
          'TENEZ-VOUS jusqu’à la fin des secousses puis attendez 60 secondes avant de sortir.',
          'Vérifiez l’absence d’odeur de gaz et évacuez sans séparer les familles.',
        ],
        criticalWarning:
          'Attendez-vous à de fortes répliques ; n’empruntez ni ascenseurs ni escaliers fissurés.',
      },
      hi: {
        title: 'भूकंप सुरक्षा: झुकें, ढकें और थामे रहें',
        subtitle: 'घर और स्कूल के भीतर सुरक्षा तथा आफ्टरशॉक सावधानी',
        summary:
          'झटके पूरी तरह रुकने तक अंदर रहें और बच्चों को शांत रखकर खिड़कियों से दूर मज़बूत मेज़ के नीचे सुरक्षित करें।',
        steps: [
          'तेज़ झटकों से गिरने से बचने के लिए तुरंत घुटनों और हाथों के बल झुक जाएँ।',
          'खिड़कियों से दूर किसी मज़बूत मेज़ के नीचे सिर और गर्दन को ढक लें।',
          'कंपन रुकने तक मेज़ को थामे रहें और बाहर निकलने से पहले 60 सेकंड प्रतीक्षा करें।',
          'गैस रिसाव की जाँच करें और परिवार के साथ सुरक्षित खुले आश्रय में जाएँ।',
        ],
        criticalWarning:
          'आफ्टरशॉक के लिए तैयार रहें; लिफ्ट और क्षतिग्रस्त सीढ़ियों का उपयोग न करें।',
      },
    },
  },
  {
    id: 'guide-heatwave',
    hazard: 'HEATWAVE',
    gcsObjectPath: 'gs://havengrid-guides/guides/heatwave-cooling-v4.html.gz',
    standardKb: 142,
    lowBandwidthKb: 5,
    imageUrl: '/src/assets/images/guide_heatwave_cooling_1797249180745.jpg',
    imageAlt:
      'Civic illustration of a shaded municipal cooling station with clean hydration carafe and temperature warning graphic',
    translations: {
      en: {
        title: 'Extreme Heatwave & Drought Hydration Protocol',
        subtitle: 'Pediatric hydration, cold-chain meds, and municipal cooling shelters',
        summary:
          'Prolonged heatwaves, drought water shortages, and grid outages pose acute risks to infants, pregnant women, seniors, and outdoor workers.',
        steps: [
          'Offer 250 ml of safe water or oral rehydration solution every 20–30 minutes, prioritizing children and elders.',
          'Relocate to air-conditioned municipal cooling shelters with backup generators during peak hours (11:00–19:00).',
          'Store heat-sensitive prescriptions (insulin, pediatric meds) at medical shelter cold-chain stations.',
          'Cool anyone showing confusion, hot dry skin, or rapid pulse with wet cloths on neck and armpits immediately.',
        ],
        criticalWarning:
          'Confusion or lethargy in children or adults signals heatstroke — dispatch emergency EMS immediately.',
      },
      pt: {
        title: 'Onda de Calor Extrema e Protocolo de Hidratação em Secas',
        subtitle: 'Hidratação infantil, medicamentos refrigerados e abrigos climatizados',
        summary:
          'Calor extremo, seca e falta de energia representam risco imediato para bebês, gestantes, crianças e idosos.',
        steps: [
          'Ofereça 250 ml de água potável ou soro oral a cada 20–30 minutos, priorizando crianças e idosos.',
          'Procure abrigos climatizados com gerador entre 11h00 e 19h00.',
          'Armazene insulina e medicamentos sensíveis na estação médica refrigerada do abrigo.',
          'Resfrie imediatamente com panos úmidos quem apresentar confusão, pele quente ou tontura.',
        ],
        criticalWarning:
          'Confusão mental ou sonolência grave indica insolação severa — acione atendimento médico imediato.',
      },
      es: {
        title: 'Ola de Calor Extrema y Protocolo ante Sequía',
        subtitle: 'Hidratación pediátrica, cadena de frío y centros de enfriamiento',
        summary:
          'El calor prolongado y la escasez de agua ponen en peligro inmediato a bebés, embarazadas, niños y mayores.',
        steps: [
          'Ofrezca 250 ml de agua segura o suero oral cada 20–30 minutos, priorizando a menores y mayores.',
          'Trasládese a refugios climatizados con generadores entre las 11:00 y 19:00.',
          'Guarde insulina y medicinas sensibles en la cadena de frío médica del refugio.',
          'Enfríe con paños húmedos en cuello y axilas a quien presente mareo o confusión.',
        ],
        criticalWarning:
          'La confusión o letargo indica golpe de calor grave; solicite ambulancia de inmediato.',
      },
      fr: {
        title: 'Canicule Extrême et Protocole d’Hydratation Sécheresse',
        subtitle: 'Hydratation pédiatrique, chaîne du froid et abris climatisés',
        summary:
          'Les vagues de chaleur prolongées et pénuries d’eau exposent les nourrissons, femmes enceintes et aînés à un risque vital.',
        steps: [
          'Donnez 250 ml d’eau potable ou solution de réhydratation toutes les 20–30 minutes.',
          'Rejoignez un abri climatisé équipé d’un groupe électrogène entre 11h00 et 19h00.',
          'Stockez l’insuline et médicaments thermosensibles dans la chaîne du froid médicale.',
          'Rafraîchissez avec des linges humides toute personne confuse ou prise de vertiges.',
        ],
        criticalWarning:
          'Une confusion mentale signale un coup de chaleur grave : déclenchez immédiatement les secours.',
      },
      hi: {
        title: 'भीषण लू और सूखा जलयोजन प्रोटोकॉल',
        subtitle: 'शिशु-बाल जलयोजन, कोल्ड-चेन दवाएँ और शीतलन केंद्र',
        summary:
          'अत्यधिक गर्मी, सूखा और बिजली कटौती शिशुओं, गर्भवती महिलाओं, बच्चों और बुजुर्गों के लिए गंभीर खतरा पैदा करती है।',
        steps: [
          'बच्चों और बुजुर्गों को हर 20–30 मिनट में 250 मि.ली. स्वच्छ पानी या ओआरएस घोल दें।',
          'दोपहर 11:00 से शाम 7:00 के बीच जनरेटर युक्त वातानुकूलित शीतलन आश्रय में रहें।',
          'इंसुलिन और बच्चों की संवेदनशील दवाएँ चिकित्सा आश्रय की कोल्ड-चेन में रखें।',
          'चक्कर, गर्म सूखी त्वचा या भ्रम दिखने पर तुरंत गीले कपड़े से शरीर ठंडा करें।',
        ],
        criticalWarning:
          'बच्चों या वयस्कों में भ्रम या बेहोशी गंभीर हीटस्ट्रोक का संकेत है — तुरंत चिकित्सा सहायता बुलाएँ।',
      },
    },
  },
];
