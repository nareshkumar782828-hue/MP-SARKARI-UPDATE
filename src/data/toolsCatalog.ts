export type ToolId =
  | 'jpg-to-pdf'
  | 'pdf-to-jpg'
  | 'merge-pdf'
  | 'split-pdf'
  | 'compress-pdf'
  | 'organize-pdf'
  | 'image-compress'
  | 'photo-resizer'
  | 'image-converter';

export type ToolCategory = 'pdf' | 'image';

export interface ToolCatalogItem {
  id: ToolId;
  category: ToolCategory;
  titleEn: string;
  titleHi: string;
  shortDescHi: string;
  badgeText: string;
}

export const TOOLS_CATALOG: ToolCatalogItem[] = [
  {
    id: 'jpg-to-pdf',
    category: 'pdf',
    titleEn: 'JPG to PDF',
    titleHi: 'फोटो से PDF बनाएं',
    shortDescHi: 'एक या अधिक JPG, PNG, WebP फोटो को क्रम से जोड़कर तुरंत PDF बनाएं।',
    badgeText: 'JPG / PNG → PDF',
  },
  {
    id: 'pdf-to-jpg',
    category: 'pdf',
    titleEn: 'PDF to JPG / PNG',
    titleHi: 'PDF से फोटो निकालें',
    shortDescHi: 'PDF के हर पेज को स्पष्ट JPG या PNG इमेज में बदलें और ZIP डाउनलोड करें।',
    badgeText: 'PDF → JPG / PNG',
  },
  {
    id: 'merge-pdf',
    category: 'pdf',
    titleEn: 'Merge PDF',
    titleHi: 'कई PDF को एक में जोड़ें',
    shortDescHi: 'अनेक PDF दस्तावेज़ों (मार्कशीट, प्रमाणपत्र) को सही क्रम में मर्ज करें।',
    badgeText: 'Combine PDF',
  },
  {
    id: 'split-pdf',
    category: 'pdf',
    titleEn: 'Split / Extract PDF',
    titleHi: 'PDF पेज अलग करें',
    shortDescHi: 'PDF से चुनिंदा पेज (जैसे 1-3, 5) निकालें या सभी पेज अलग-अलग करें।',
    badgeText: 'Extract Pages',
  },
  {
    id: 'compress-pdf',
    category: 'pdf',
    titleEn: 'Compress PDF',
    titleHi: 'PDF फाइल साइज कम करें',
    shortDescHi: 'सरकारी फॉर्म की KB/MB सीमा के अनुसार PDF का साइज कम करें।',
    badgeText: 'Reduce PDF Size',
  },
  {
    id: 'organize-pdf',
    category: 'pdf',
    titleEn: 'Rotate / Delete Pages',
    titleHi: 'PDF पेज घुमाएं / हटाएं',
    shortDescHi: 'किसी भी पेज को 90°/180° घुमाएं या अनावश्यक पेज हटाकर नई PDF सेव करें।',
    badgeText: 'Rotate & Delete',
  },
  {
    id: 'image-compress',
    category: 'image',
    titleEn: 'Image KB Compressor',
    titleHi: 'फोटो साइज (KB) कम करें',
    shortDescHi: '20 KB, 50 KB, 100 KB या मनचाहे साइज में फोटो कंप्रेस करें।',
    badgeText: 'Target KB',
  },
  {
    id: 'photo-resizer',
    category: 'image',
    titleEn: 'Exam Photo & Sign Resizer',
    titleHi: 'फॉर्म फोटो, साइन व नाम-तारीख',
    shortDescHi: 'MPESB, SSC, UPSC साइज में फोटो-हस्ताक्षर बनाएं और नाम-तारीख पट्टी जोड़ें।',
    badgeText: 'MPESB / SSC / UPSC',
  },
  {
    id: 'image-converter',
    category: 'image',
    titleEn: 'Format Converter & Joiner',
    titleHi: 'इमेज कन्वर्टर व फोटो+साइन जोड़ें',
    shortDescHi: 'JPG/PNG/WebP बदलें या फॉर्म हेतु फोटो व हस्ताक्षर एक टेम्पलेट में जोड़ें।',
    badgeText: 'Convert & Join',
  },
];

export function isValidToolId(value: string | undefined): value is ToolId {
  return TOOLS_CATALOG.some((item) => item.id === value);
}
