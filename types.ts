
export interface PointTransaction {
  id: string;
  date: string;        // YYYY-MM-DD
  description: string; // p.sh. "Shtim manual", "Shlyerje - Fatura #5507"
  points: number;      // pozitiv = fituar, negativ = shlyerë
  valueInLek?: number; // vlera LEK për shlyerjet
  balance: number;     // bilanci pas kësaj transaksioni
  invoiceId?: string;
}

export interface Client {
  id: string;
  code?: string;   // Kodi unik i klientit p.sh. KL001
  name: string;
  city: string;
  address: string;
  phone: string;
  email: string;
  points?: number;
  pointTransactions?: PointTransaction[];
  photo?: string;
}

export interface PreferentialPrice {
  clientId: string;
  price: number;
}

export interface Item {
  id: string;
  name: string;
  unit: string;
  price: number;
  purchasePrice?: number;
  preferentialPrices?: PreferentialPrice[];
  stock?: number;
  code?: string; // Kodi i artikullit (shfaqet në kolonën KODI të faturës)
  supplier?: string; // Furnitori (emërtim nga fletëhyrjet, p.sh. MAGAZINA QENDRORE)
}

export interface Payment {
  id: string;
  date: string;   // YYYY-MM-DD
  amount: number;
  note?: string;
  manual?: boolean; // Arkëtim pa faturim, i regjistruar nga profili i klientit
}

export interface InvoiceItem {
  itemId: string;
  name: string;
  code?: string; // Kodi i artikullit
  description?: string;
  quantity: number;
  price: number;
  originalPrice?: number;
  total: number;
}

export interface Invoice {
  id: string;
  invoiceNumber: string;
  date: string;
  clientId: string;
  clientCode?: string; // Kodi unik i klientit (për lidhje të sigurt)
  clientName: string;
  clientCity?: string; // Qyteti i ruajtur në momentin e faturimit
  clientPhone?: string;
  items: InvoiceItem[];
  currency: 'Lek' | 'EUR';
  subtotal: number;
  tax: number;
  previousBalance: number;
  previousBalanceLabel?: string; // Etiketa e personalizuar
  amountPaid: number;
  amountPaidLabel?: string; // Etiketa e personalizuar
  total: number;
  status: 'E paguar' | 'Pa paguar' | 'Pasuar' | 'Anuluar';
  notes?: string; // Shënime shtesë
  paymentDate?: string; // Data kur faturë është paguar
  payments?: Payment[]; // Arketimet e pjesshme me datë
  showOriginalPrice?: boolean; // Shfaq çmimin origjinal të barritur me vijë
  pointsUsed?: number;    // Numri i pikëve të përdorura
  pointsValue?: number;   // Vlera LEK e pikëve të shlyera
}

export interface StockEntryItem {
  itemId: string;
  name: string;
  quantity: number;
  purchasePrice: number;
  sellingPrice: number;
  total: number;
}

export interface StockEntry {
  id: string;
  entryNumber: string;
  date: string;
  origin: string;
  items: StockEntryItem[];
  totalPurchaseValue: number;
  totalSellingValue: number; // Vlera totale në shitje
  notes?: string;
}

export interface OperativeEntry {
  id: string;
  date: string;        // YYYY-MM-DD
  description: string; // p.sh. Qira, Taksa
  amount: number;      // gjithmonë LEK
  note?: string;
  method?: 'banke' | 'dore'; // forma e pagesës (nuk ndikon në llogaritje)
}

export interface BusinessConfig {
  name: string;
  nipt: string;
  address: string;
  phone: string;
  email: string;
  website: string;
  logoUrl?: string;
  qrCodeUrl?: string;
  slogan?: string;
  invoiceTemplate?: 1 | 2 | 3 | 4 | 5 | 6;
  operativeEntries?: OperativeEntry[]; // shpenzimet operative (qira, taksa...)
  itemFontSize?: number;
  itemFont?: string;
  watermarkUrl?: string;
  watermarkSize?: number;
  watermarkOpacity?: number;
  watermarkX?: number;
  watermarkY?: number;
  watermarkDesaturate?: boolean;
  thermalWidth?: number;   // gjerësia e printerit termal në mm (default 80)
  // Tekstet e editueshmë të faturës
  labelFature?: string;
  labelKlienti?: string;
  labelArtikulli?: string;
  labelSasia?: string;
  labelCmimi?: string;
  labelTotali?: string;
  labelNentotali?: string;
  labelGjendja?: string;
  labelPaguar?: string;
  labelDetyrimi?: string;
  labelTeprica?: string;
  labelFaleminderit?: string;
}

export interface CashEntry {
  id: string;
  date: string;        // YYYY-MM-DD
  type: 'pagese' | 'terheqje';
  description: string;
  amount: number;      // shuma e paguar (gjithmonë LEK)
  invoiceAmount?: number; // shuma totale e faturës (vetëm për pagesë)
  paidAmount?: number;    // shuma e paguar (nëse e pjesshme)
  note?: string;       // Shënime shtesë (opsionale)
}

export type View = 'dashboard' | 'invoices' | 'clients' | 'items' | 'new-invoice' | 'settings' | 'stock-entries' | 'new-stock-entry' | 'admin' | 'arka' | 'operative';
