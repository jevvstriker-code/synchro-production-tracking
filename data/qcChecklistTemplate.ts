import { CriticalityClass, QCChecklistData, QCChecklistItemEntry } from '@/types/qc';

export interface QCChecklistSectionDef {
  code: 'A' | 'B' | 'C' | 'D' | 'E';
  title: string;
  defectStageName: string;
  items: {
    srNo: string;
    particulars: string;
    criticality: CriticalityClass;
    placeholder?: string;
  }[];
}

export const F_QC_04_SECTIONS: QCChecklistSectionDef[] = [
  {
    code: 'A',
    title: 'FABRICATION STAGE',
    defectStageName: 'Fabrication',
    items: [
      { srNo: '1.0', particulars: 'Overall Dimensions of Panel ( H x W x D )', criticality: 'C2', placeholder: 'e.g. 1800x1200x1000' },
      { srNo: '2.0', particulars: 'Load member / Frame thickness ( mm )', criticality: 'C2', placeholder: 'e.g. 2mm' },
      { srNo: '3.0', particulars: 'Doors Sheet Thickness ( mm )', criticality: 'C2', placeholder: 'e.g. 1.6mm' },
      { srNo: '4.0', particulars: 'Gland Plate Sheet Thickness ( mm )', criticality: 'C2', placeholder: 'e.g. 3mm' },
      { srNo: '5.0', particulars: 'Mounting Arrangement of Panel : Wall / Base / Stand', criticality: 'C2', placeholder: 'Wall / Base / Stand' },
      { srNo: '6.0', particulars: 'Stand or base channel nut bolt tightness', criticality: 'C1' },
      { srNo: '7.0', particulars: 'Lifting Hook arrangements', criticality: 'C1' },
      { srNo: '8.0', particulars: 'Door Lock, Hinges (door must be operate properly)', criticality: 'C2' },
      { srNo: '9.0', particulars: 'Doors - no diagonal twist & Proper Alignment & proper locking and unlocking', criticality: 'C2' },
      { srNo: '10.0', particulars: 'Unused extra hole must be filled up', criticality: 'C2' },
      { srNo: '11.0', particulars: 'Cable entry Bottom / Top or Bus Duct Provision', criticality: 'C2', placeholder: 'Bottom / Top / Bus Duct' },
      { srNo: '12.0', particulars: 'Earthing cut out as per earthbus size', criticality: 'C1' },
      { srNo: '13.0', particulars: 'Proper welding at joints', criticality: 'C1' },
      { srNo: '14.0', particulars: 'Paint Shade : RAL 7032 / RAL 7035 / siemens grey / havells grey', criticality: 'C3', placeholder: 'e.g. RAL 7035' },
      { srNo: '15.0', particulars: 'Thickness of Paint/Powdercoating: should be more than 85 microns at any point', criticality: 'C2', placeholder: 'e.g. 88, 90, 92 microns' },
      { srNo: '16.0', particulars: 'Nuts , bolts , earthing bolts are as per BoM ( GI / SS / MS 8.8 )', criticality: 'C1', placeholder: 'e.g. MS 8.8 / SS' },
      { srNo: '17.0', particulars: 'Earthing Wire(2.5Sqmm): All Doors & Earthing Terminals at both ends with Earth symbol if required or demanding', criticality: 'C2' },
      { srNo: '18.0', particulars: 'Gasketing of Doors,Covers,Joints,Busbar-alley, Terminal chamber', criticality: 'C2' },
    ],
  },
  {
    code: 'B',
    title: 'BUSBAR WORK POINTS',
    defectStageName: 'Busbar',
    items: [
      { srNo: '1.0', particulars: 'BusBar M.O.C : Aluminium / Copper', criticality: 'C1', placeholder: 'Aluminium / Copper' },
      { srNo: '2.0', particulars: 'BusBar Size: (1) Main', criticality: 'C1', placeholder: 'e.g. 125x10x2R' },
      { srNo: '3.0', particulars: '(2) Horizontal-Mains:', criticality: 'C1', placeholder: 'e.g. 60x10x2R' },
      { srNo: '4.0', particulars: '(3) Vertical Chamber-1,2,3,4:', criticality: 'C1', placeholder: 'e.g. 50x10x1R' },
      { srNo: '5.0', particulars: '(4) Neutral', criticality: 'C1', placeholder: 'Size or N/A' },
      { srNo: '6.0', particulars: '(5) Earth', criticality: 'C1', placeholder: 'e.g. 50x6x1R' },
      { srNo: '7.0', particulars: 'BUSBAR with Non Conductive Support with HS Sleeves With Color identification of Phase/Neutral / Earth', criticality: 'C2' },
      { srNo: '8.0', particulars: 'Make sure busbar is not overlap on sleeve for better conductivity', criticality: 'C2' },
      { srNo: '9.0', particulars: 'Shrouding with Polycarbonate sheet for Open Busbar & On Backside Door and for MCCB very near to door for all type of panel', criticality: 'C1' },
      { srNo: '10.0', particulars: 'Clearance of 25 mm minimum is maintained in phases & 18mm for phase to neutral or phase to earth', criticality: 'C1' },
      { srNo: '11.0', particulars: 'Edges not sharpen of Phase/Neutral/Earth busbar', criticality: 'C1' },
      { srNo: '12.0', particulars: 'All Busbar joints nut bolt checked with proper torque and torque marking with blue color', criticality: 'C1' },
    ],
  },
  {
    code: 'C',
    title: 'SWITCHGEAR AND MOUNTING',
    defectStageName: 'Switchgear',
    items: [
      { srNo: '1.0', particulars: 'Make/Rating/Qty of switchgear As per B.O.M / Dwg', criticality: 'C1' },
      { srNo: '2.0', particulars: 'Check connection for MCB/MCCB/TIMER/CT/PT, etc.', criticality: 'C1' },
      { srNo: '3.0', particulars: 'Rack In / Rack Out Operation of ACB', criticality: 'C1' },
      { srNo: '4.0', particulars: 'Inspect phase barriers for MCCB and Air Circuit breaker', criticality: 'C1' },
      { srNo: '5.0', particulars: 'Support of switchgear items are proper and if any nut bolt used must be tight', criticality: 'C2' },
      { srNo: '6.0', particulars: "CT's on busbars are suitably mounted", criticality: 'C1' },
    ],
  },
  {
    code: 'D',
    title: 'WIRING & TESTING POINTS',
    defectStageName: 'Wiring',
    items: [
      { srNo: '1.0', particulars: 'Ferrules , Lugging for Wires PVC Cable tray for Cabling', criticality: 'C2' },
      { srNo: '2.0', particulars: 'Wire color coding as per BoM', criticality: 'C2' },
      { srNo: '3.0', particulars: 'Tightness of each terminal', criticality: 'C1' },
      { srNo: '4.0', particulars: 'Provision of CT Shorting terminals (where ever specified)', criticality: 'C1' },
      { srNo: '5.0', particulars: 'Exhaust Fan Suction or Discharge Side and also with Guard and check working or not', criticality: 'C2' },
      { srNo: '6.0', particulars: 'If any Contactor installed makes sure no humming sound', criticality: 'C1' },
      { srNo: '7.0', particulars: 'Operation/Alignment of S/w,PushButtons,Indication Lamp', criticality: 'C1' },
      { srNo: '8.0', particulars: 'On off operation of breaker electrically', criticality: 'C1' },
      { srNo: '9.0', particulars: 'Check breaker spring charge manually working or not', criticality: 'C2' },
      { srNo: '10.0', particulars: 'High Voltage Test 2.5KV for 1 minute & Megger Test 1000V DC', criticality: 'C1' },
      { srNo: '11.0', particulars: 'Cleaning Of Panel Inside/Outside at the time of dispatch', criticality: 'C3' },
      { srNo: '12.0', particulars: 'Paint touch up before dispatch', criticality: 'C2' },
    ],
  },
  {
    code: 'E',
    title: 'STICKERING AND LABELLING',
    defectStageName: 'Label / Sticker Fixing',
    items: [
      { srNo: '1.0', particulars: 'Danger Labels & Shock warning Labels', criticality: 'C2' },
      { srNo: '2.0', particulars: 'Name plate and Feeder stickering', criticality: 'C2' },
      { srNo: '3.0', particulars: "All processes completed and verified. After successful testing, apply 'OK TESTED' sticker", criticality: 'C3' },
    ],
  },
];

export function createDefaultChecklistData(overrides?: Partial<QCChecklistData>): QCChecklistData {
  const items: QCChecklistItemEntry[] = [];
  F_QC_04_SECTIONS.forEach((sec) => {
    sec.items.forEach((it) => {
      items.push({
        id: `${sec.code}-${it.srNo}`,
        section: sec.code,
        srNo: it.srNo,
        particulars: it.particulars,
        criticality: it.criticality,
        status: '',
        observation: '',
        reworkSign: '',
      });
    });
  });

  return {
    docNo: 'F-QC-04',
    revisionNo: 'Rev-R02',
    effectiveDate: '01-10-2026',
    clientNameCode: '',
    inspectionDate: new Date().toISOString().substring(0, 10),
    panelType: 'Indoor',
    qty: 1,
    panelName: '',
    panelSrNo: '',
    vendorName: '',
    ctType: '',
    ctVA: '',
    ctRating: '',
    ctClass: '',
    ctSerialNo: '',
    inspectorName: '',
    inspectorSign: '',
    approvedBy: '',
    items,
    ...overrides,
  };
}
