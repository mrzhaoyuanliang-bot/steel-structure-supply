// src/data/projectDisplayData.ts
// Display-layer English mapping for known project codes.
// DB stores Chinese; this file provides conservative English equivalents
// without modifying any database content.

export interface ProjectDisplayInfo {
  title: string;
  summary: string;
  content: string; // English Markdown fallback used in place of Chinese DB contentMd
}

const PROJECT_DISPLAY_MAP: Record<string, ProjectDisplayInfo> = {
  project_greenhouse_processing: {
    title: "Greenhouse Steel Structure Fabrication",
    summary:
      "Custom steel framing and structural fabrication for agricultural and commercial greenhouse projects, including galvanized pipe frames, trusses, and connection systems.",
    content: [
      "## Project Scope",
      "",
      "This case covers the fabrication and supply of steel structures for greenhouse projects:",
      "",
      "- **Structural frame design** based on customer specifications",
      "- **Galvanized pipe & profile fabrication** for main frames, trusses, and purlins",
      "- **Connection parts and bracing** supplied for on-site assembly",
      "",
      "## Materials & Processing",
      "",
      "- Hot-dip galvanized steel pipes and profiles",
      "- Cutting, drilling, and welding per engineering drawings",
      "- Dimensional and surface inspection prior to dispatch",
      "",
      "## Why This Matters",
      "",
      "Steel greenhouse structures require corrosion resistance, structural stability, and precise fabrication. Our experience in supplying framed structures for similar applications ensures reliable lead times and dimensional accuracy.",
      "",
      "---",
      "",
      "Interested in a similar project? [Contact us](/contact) with your specifications for a tailored quote.",
    ].join("\n"),
  },
  project_pv_carport: {
    title: "PV Carport Steel Structure",
    summary:
      "Steel support structures for photovoltaic carport installations, designed for durability and solar panel integration.",
    content: [
      "## Project Overview",
      "",
      "This project involves the fabrication and supply of steel support structures for photovoltaic (PV) carport systems. The structure is designed to support solar panels while providing covered parking.",
      "",
      "## Scope of Supply",
      "",
      "- Hot-dip galvanized steel columns and beams",
      "- Purlin and rail systems for panel mounting",
      "- Bracing and connection kits",
      "",
      "## Fabrication Capabilities",
      "",
      "- Structural steel cutting, welding, and surface treatment",
      "- Dimensional inspection per shop drawings",
      "- Bundle marking for efficient on-site assembly",
      "",
      "---",
      "",
      "Contact us with your PV carport requirements for a fabrication assessment and quote.",
    ].join("\n"),
  },
  project_strip_slitting_leveling: {
    title: "Steel Strip Slitting & Leveling",
    summary:
      "Precision slitting and leveling services for hot-rolled and cold-rolled steel strip, producing customized widths and flatness for downstream processing.",
    content: [
      "## Service Description",
      "",
      "We provide slitting and leveling (cut-to-length) services for steel strip, processing master coils into customer-specified widths and flat sheets.",
      "",
      "## Capabilities",
      "",
      "- **Slitting**: Narrow coils to custom widths from hot-rolled and cold-rolled strip",
      "- **Leveling & Cutting**: Flattening and shearing to precise lengths",
      "- **Edge conditioning**: Deburring and edge trimming available",
      "",
      "## Typical Applications",
      "",
      "- Strip for pipe and tube forming",
      "- Blanking for stamping and fabrication",
      "- Narrow strip for strapping and packaging",
      "",
      "## Quality",
      "",
      "Dimensional tolerances verified per order specifications. Surface condition inspected before loading.",
      "",
      "---",
      "",
      "Send us your strip specifications and we will prepare a processing plan and quote.",
    ].join("\n"),
  },
  project_strip_pickling: {
    title: "Pickled Steel Strip Supply",
    summary:
      "Supply of pickled and oiled steel strip with consistent surface quality, suitable for cold forming, drawing, and painting applications.",
    content: [
      "## Product Description",
      "",
      "Pickled steel strip (also known as pickled & oiled or P&O) is hot-rolled strip that has been acid-treated to remove mill scale, then oiled to resist oxidation. The result is a clean surface ready for further processing.",
      "",
      "## Key Features",
      "",
      "- **Clean surface**: Free of mill scale for consistent forming and painting",
      "- **Uniform thickness**: Tight tolerances for downstream operations",
      "- **Oiled finish**: Temporary corrosion protection during transit and storage",
      "",
      "## Typical Applications",
      "",
      "- Cold forming and bending",
      "- Stamped and drawn parts",
      "- Painting and coating lines",
      "- Welded tube and profile production",
      "",
      "## Supply Information",
      "",
      "Available in coil or cut lengths. Width, thickness, and coil weight can be tailored to your requirements.",
      "",
      "---",
      "",
      "Contact us with your pickled strip specifications for availability and pricing.",
    ].join("\n"),
  },
};

export function getProjectDisplay(code: string): ProjectDisplayInfo | undefined {
  return PROJECT_DISPLAY_MAP[code];
}

/** Generic English fallback content used when no display mapping exists for a project code. */
export const FALLBACK_PROJECT_CONTENT = [
  "## Project Overview",
  "",
  "This project showcases our steel fabrication and supply capabilities. Details including material specifications, processing methods, and quality control procedures are available upon request.",
  "",
  "## Our Services",
  "",
  "- Steel product supply (strip, pipe, profile, galvanized)",
  "- Custom processing: slitting, cutting, bending, punching",
  "- Fabrication coordination per engineering drawings",
  "- Delivery and logistics support",
  "",
  "---",
  "",
  "For detailed project information or to request a similar solution, [contact us](/contact) with your requirements.",
].join("\n");
