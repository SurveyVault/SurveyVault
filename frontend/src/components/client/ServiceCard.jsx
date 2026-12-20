// import { useState } from "react";
// import Modal from "../common/Modal";
// import ServiceRequestModal from "./ServiceRequestModal";

// const SERVICES = [
//   {
//     id: "land-survey",
//     title: "Land Survey",
//     titleTelugu: "భూమి సర్వే",
//     description: "Accurate boundary and topographic surveys for agricultural and residential land using modern GPS equipment.",
//     descriptionTelugu: "ఆధునిక GPS పరికరాలతో వ్యవసాయ మరియు నివాస భూముల కోసం ఖచ్చితమైన హద్దు మరియు స్థలాకృతి సర్వేలు.",
//     icon: "📐",
//     gradient: "from-blue-500 to-indigo-600",
//     lightBg: "bg-blue-50",
//     tag: "Most Popular",
//     tagColor: "bg-blue-600",
//   },
//   {
//     id: "construction-survey",
//     title: "Construction Survey",
//     titleTelugu: "నిర్మాణ సర్వే",
//     description: "Pre-construction layout, setting out, and as-built surveys for residential and commercial buildings.",
//     descriptionTelugu: "నివాస మరియు వాణిజ్య భవనాల కోసం నిర్మాణ పూర్వ లేఅవుట్, సెట్టింగ్ అవుట్ సర్వేలు.",
//     icon: "🏗️",
//     gradient: "from-orange-500 to-amber-600",
//     lightBg: "bg-orange-50",
//   },
//   {
//     id: "gps-mapping",
//     title: "GPS Mapping",
//     titleTelugu: "GPS మ్యాపింగ్",
//     description: "High-precision GPS mapping for large areas including farmland, infrastructure, and municipal projects.",
//     descriptionTelugu: "వ్యవసాయ భూమి, మౌలిక సదుపాయాల కోసం అధిక ఖచ్చితత GPS మ్యాపింగ్.",
//     icon: "🛰️",
//     gradient: "from-violet-500 to-purple-600",
//     lightBg: "bg-violet-50",
//   },
//   {
//     id: "drone-survey",
//     title: "Drone Survey",
//     titleTelugu: "డ్రోన్ సర్వే",
//     description: "Aerial drone surveys for large-scale mapping, orthophotos, and 3D terrain modeling.",
//     descriptionTelugu: "పెద్ద మ్యాపింగ్, ఆర్థోఫోటోలు మరియు 3D భూభాగ మోడలింగ్ కోసం వైమానిక డ్రోన్ సర్వేలు.",
//     icon: "🚁",
//     gradient: "from-teal-500 to-emerald-600",
//     lightBg: "bg-teal-50",
//     tag: "New",
//     tagColor: "bg-teal-600",
//   },
//   {
//     id: "boundary-marking",
//     title: "Boundary Marking",
//     titleTelugu: "హద్దు గుర్తింపు",
//     description: "Physical marking of property boundaries with concrete pillars and official documentation.",
//     descriptionTelugu: "కాంక్రీట్ స్తంభాలు మరియు అధికారిక పత్రాలతో ఆస్తి హద్దుల భౌతిక గుర్తింపు.",
//     icon: "🗺️",
//     gradient: "from-rose-500 to-pink-600",
//     lightBg: "bg-rose-50",
//   },
//   {
//     id: "document-processing",
//     title: "Document Processing",
//     titleTelugu: "పత్రాల ప్రాసెసింగ్",
//     description: "Assistance with land record documentation, mutation, pattadar passbook, and government submissions.",
//     descriptionTelugu: "భూమి రికార్డుల పత్రాలు, మ్యుటేషన్, పట్టాదారు పాస్‌బుక్ మరియు ప్రభుత్వ సమర్పణలలో సహాయం.",
//     icon: "📄",
//     gradient: "from-slate-500 to-slate-700",
//     lightBg: "bg-slate-50",
//   },
// ];

// export { SERVICES };

// function ServiceCardItem({ service, onBook }) {
//   return (
//     <div className="group bg-white rounded-2xl border border-slate-100 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all duration-200 overflow-hidden flex flex-col">
//       {/* Header gradient */}
//       <div className={`relative h-24 bg-gradient-to-br ${service.gradient} flex items-center justify-center`}>
//         <span className="text-4xl filter drop-shadow">{service.icon}</span>

//         {/* Tag */}
//         {service.tag && (
//           <span className={`absolute top-3 right-3 px-2 py-0.5 ${service.tagColor} text-white text-[10px] font-bold rounded-full`}>
//             {service.tag}
//           </span>
//         )}

//         {/* Bottom curve */}
//         <div className="absolute bottom-0 left-0 right-0 h-4 bg-white rounded-t-2xl" />
//       </div>

//       {/* Body */}
//       <div className="flex-1 flex flex-col px-4 pb-4 pt-1">
//         <div className="mb-3">
//           <h3 className="text-sm font-bold text-slate-800 leading-tight">{service.title}</h3>
//           <p className="text-xs text-blue-500 font-medium mt-0.5">{service.titleTelugu}</p>
//         </div>

//         <p className="text-xs text-slate-500 leading-relaxed flex-1 line-clamp-3">
//           {service.description}
//         </p>

//         <button
//           onClick={() => onBook(service)}
//           className={`mt-4 w-full py-2.5 rounded-xl bg-gradient-to-r ${service.gradient} text-white text-xs font-bold
//             hover:opacity-90 active:scale-95 transition-all duration-150 shadow-sm flex items-center justify-center gap-2`}
//         >
//           <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
//             <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M12 4v16m8-8H4"/>
//           </svg>
//           Book Service / బుక్ చేయండి
//         </button>
//       </div>
//     </div>
//   );
// }

// export default function ServiceCard() {
//   const [selected, setSelected] = useState(null);

//   return (
//     <>
//       <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4">
//         {SERVICES.map((service) => (
//           <ServiceCardItem
//             key={service.id}
//             service={service}
//             onBook={setSelected}
//           />
//         ))}
//       </div>

//       {/* Booking modal */}
//       <Modal
//         open={!!selected}
//         onClose={() => setSelected(null)}
//         size="md"
//         showCloseButton
//       >
//         {selected && (
//           <ServiceRequestModal
//             service={selected}
//             onClose={() => setSelected(null)}
//           />
//         )}
//       </Modal>
//     </>
//   );
// }
















import { useEffect, useState } from "react";
import { collection, onSnapshot } from "firebase/firestore";
import { db } from "../../services/firebase";
import Modal from "../common/Modal";
import ServiceRequestModal from "./ServiceRequestModal";

export const LEGACY_SERVICES = [
  {
    id: "land-survey",
    title: "Land Survey",
    titleTelugu: "భూమి సర్వే",
    description: "Accurate boundary and topographic surveys for agricultural and residential land using modern GPS equipment.",
    descriptionTelugu: "ఆధునిక GPS పరికరాలతో వ్యవసాయ మరియు నివాస భూముల కోసం ఖచ్చితమైన హద్దు మరియు స్థలాకృతి సర్వేలు.",
    icon: "📐",
    gradient: "from-blue-500 to-indigo-600",
    lightBg: "bg-blue-50",
    tag: "Most Popular",
    tagColor: "bg-blue-600",
  },
  {
    id: "construction-survey",
    title: "Construction Survey",
    titleTelugu: "నిర్మాణ సర్వే",
    description: "Pre-construction layout, setting out, and as-built surveys for residential and commercial buildings.",
    descriptionTelugu: "నివాస మరియు వాణిజ్య భవనాల కోసం నిర్మాణ పూర్వ లేఅవుట్, సెట్టింగ్ అవుట్ సర్వేలు.",
    icon: "🏗️",
    gradient: "from-orange-500 to-amber-600",
    lightBg: "bg-orange-50",
  },
  {
    id: "gps-mapping",
    title: "GPS Mapping",
    titleTelugu: "GPS మ్యాపింగ్",
    description: "High-precision GPS mapping for large areas including farmland, infrastructure, and municipal projects.",
    descriptionTelugu: "వ్యవసాయ భూమి, మౌలిక సదుపాయాల కోసం అధిక ఖచ్చితత GPS మ్యాపింగ్.",
    icon: "🛰️",
    gradient: "from-violet-500 to-purple-600",
    lightBg: "bg-violet-50",
  },
  {
    id: "drone-survey",
    title: "Drone Survey",
    titleTelugu: "డ్రోన్ సర్వే",
    description: "Aerial drone surveys for large-scale mapping, orthophotos, and 3D terrain modeling.",
    descriptionTelugu: "పెద్ద మ్యాపింగ్, ఆర్థోఫోటోలు మరియు 3D భూభాగ మోడలింగ్ కోసం వైమానిక డ్రోన్ సర్వేలు.",
    icon: "🚁",
    gradient: "from-teal-500 to-emerald-600",
    lightBg: "bg-teal-50",
    tag: "New",
    tagColor: "bg-teal-600",
  },
  {
    id: "boundary-marking",
    title: "Boundary Marking",
    titleTelugu: "హద్దు గుర్తింపు",
    description: "Physical marking of property boundaries with concrete pillars and official documentation.",
    descriptionTelugu: "కాంక్రీట్ స్తంభాలు మరియు అధికారిక పత్రాలతో ఆస్తి హద్దుల భౌతిక గుర్తింపు.",
    icon: "🗺️",
    gradient: "from-rose-500 to-pink-600",
    lightBg: "bg-rose-50",
  },
  {
    id: "document-processing",
    title: "Document Processing",
    titleTelugu: "పత్రాల ప్రాసెసింగ్",
    description: "Assistance with land record documentation, mutation, pattadar passbook, and government submissions.",
    descriptionTelugu: "భూమి రికార్డుల పత్రాలు, మ్యుటేషన్, పట్టాదారు పాస్‌బుక్ మరియు ప్రభుత్వ సమర్పణలలో సహాయం.",
    icon: "📄",
    gradient: "from-slate-500 to-slate-700",
    lightBg: "bg-slate-50",
  },
];

export const SERVICES = LEGACY_SERVICES;

const GRADIENTS = [
  "from-blue-500 to-indigo-600",
  "from-orange-500 to-amber-600",
  "from-violet-500 to-purple-600",
  "from-teal-500 to-emerald-600",
  "from-rose-500 to-pink-600",
  "from-slate-500 to-slate-700",
];

function toCard(docSnap) {
  const data = docSnap.data();
  const legacy = LEGACY_SERVICES.find((s) => s.id === docSnap.id);
  return {
    id: docSnap.id,
    title: data.label || data.title || legacy?.title || "Service",
    titleTelugu: data.label_te || data.titleTelugu || legacy?.titleTelugu || "",
    description: data.desc || data.description || legacy?.description || "",
    descriptionTelugu: data.desc_te || data.descriptionTelugu || legacy?.descriptionTelugu || "",
    icon: data.icon || legacy?.icon || "📍",
    gradient: data.gradient || legacy?.gradient || GRADIENTS[0],
    lightBg: legacy?.lightBg || "bg-slate-50",
    tag: data.tag || legacy?.tag,
    tagColor: data.tagColor || legacy?.tagColor,
    amount: Number(data.amount) || 0,
    cgstPercent: data.cgstPercent ?? 9,
    sgstPercent: data.sgstPercent ?? 9,
    price: data.price || "",
    enabled: data.enabled !== false,
    order: data.order ?? 999,
    category: data.category || "",
  };
}

function ServiceCardItem({ service, onBook }) {
  return (
    <div className="group bg-white rounded-2xl border border-slate-100 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all duration-200 overflow-hidden flex flex-col">
      <div className={`relative h-24 bg-gradient-to-br ${service.gradient} flex items-center justify-center`}>
        <span className="text-4xl filter drop-shadow">{service.icon}</span>
        {service.tag && (
          <span className={`absolute top-3 right-3 px-2 py-0.5 ${service.tagColor} text-white text-[10px] font-bold rounded-full`}>
            {service.tag}
          </span>
        )}
        <div className="absolute bottom-0 left-0 right-0 h-4 bg-white rounded-t-2xl" />
      </div>
      <div className="flex-1 flex flex-col px-4 pb-4 pt-1">
        <div className="mb-3">
          <h3 className="text-sm font-bold text-slate-800 leading-tight">{service.title}</h3>
          <p className="text-xs text-blue-500 font-medium mt-0.5">{service.titleTelugu}</p>
        </div>
        <p className="text-xs text-slate-500 leading-relaxed flex-1 line-clamp-3">
          {service.description}
        </p>
        {service.price ? (
          <p className="text-[11px] font-bold text-slate-700 mt-2">{service.price}</p>
        ) : null}
        <button
          onClick={() => onBook(service)}
          className={`mt-4 w-full py-2.5 rounded-xl bg-gradient-to-r ${service.gradient} text-white text-xs font-bold hover:opacity-90 active:scale-95 transition-all duration-150 shadow-sm flex items-center justify-center gap-2`}
        >
          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M12 4v16m8-8H4" />
          </svg>
          Book Service / బుక్ చేయండి
        </button>
      </div>
    </div>
  );
}

export default function ServiceCard() {
  const [selected, setSelected] = useState(null);
  const [services, setServices] = useState(LEGACY_SERVICES);
  const [fromDatabase, setFromDatabase] = useState(false);

  useEffect(() => {
    const unsub = onSnapshot(
      collection(db, "services"),
      (snap) => {
        const rows = snap.docs
          .map(toCard)
          .filter((s) => s.enabled && s.id !== "subscriptions_virtual")
          .sort((a, b) => a.order - b.order || a.title.localeCompare(b.title));
        if (rows.length) {
          setServices(rows);
          setFromDatabase(true);
        } else {
          setServices(LEGACY_SERVICES);
          setFromDatabase(false);
        }
      },
      () => {
        setServices(LEGACY_SERVICES);
        setFromDatabase(false);
      }
    );
    return () => unsub();
  }, []);

  return (
    <>
      {!fromDatabase && (
        <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-100 rounded-xl px-3 py-2 mb-3">
          Showing the built-in list because no services are saved yet. Master Admin, Survey Services, Load Defaults to manage this list.
        </p>
      )}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4">
        {services.map((service) => (
          <ServiceCardItem key={service.id} service={service} onBook={setSelected} />
        ))}
      </div>
      <Modal open={!!selected} onClose={() => setSelected(null)} size="md" showCloseButton>
        {selected && (
          <ServiceRequestModal service={selected} onClose={() => setSelected(null)} />
        )}
      </Modal>
    </>
  );
}