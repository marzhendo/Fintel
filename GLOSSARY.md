# Fintel

Fintel is an offline-first personal finance desktop application for tracking daily cash flow, managing budgets, saving toward goals, and logging transactions with a local AI assistant.

## Language

### Accounts & Money

**Akun** *(EN: Account)*:
A money container representing a real wallet, cash stash, bank account, or e-wallet tracked in Fintel. Each **Akun** has a function of either **Akun Harian** or **Akun Tabungan**.
_Avoid_: Dompet digital (as umbrella term), Rekening (as umbrella term)

**Akun Harian** *(EN: Daily Account)*:
An **Akun** used for everyday income and spending. Its sum forms **Saldo Tersedia**.
_Avoid_: Akun operasional, Rekening aktif

**Akun Tabungan** *(EN: Savings Account)*:
An **Akun** dedicated to storing savings and linked to one or more **Target Tabungan**, kept separate from everyday spending.
_Avoid_: Akun simpanan, Rekening goal

**Saldo Tersedia** *(EN: Available Balance)*:
The combined balance of all active **Akun Harian** that can be spent today without touching savings.
_Avoid_: Saldo operasional, Dana bebas, Monthly balance (when referring to daily available funds)

**Pindah Dana** *(EN: Transfer)*:
A neutral movement of money between two **Akun** that does not count as income or expense. Moving money between an **Akun Harian** and an **Akun Tabungan** records a deposit or withdrawal on a **Target Tabungan**.
_Avoid_: Mutasi (as action label), Transfer dana (inconsistent casing/phrasing)

### Budgeting & Goals

**Anggaran** *(EN: Budget)*:
A spending plan that assigns a nominal **Jatah** to each expense category within a **Uang Bulanan** limit.
_Avoid_: Alokasi Budget (Envelope), Plafon jatah nominal

**Uang Bulanan** *(EN: Monthly Income)*:
The expected monthly income used as the upper limit when planning **Anggaran**.
_Avoid_: Batas atas alokasi anggaran

**Jatah** *(EN: Limit / Allowance)*:
The nominal amount set for a single category in an **Anggaran**, tracked on either a weekly or monthly cycle.
_Avoid_: Plafon, Amplop, Envelope

**Sisa Periode Lalu** *(EN: Rollover)*:
Unspent balance from a weekly **Jatah** that carries forward into the next week starting Monday.
_Avoid_: Carry-over, Carry, Akumulasi sisa

**Bagi Otomatis** *(EN: Auto-Allocate)*:
A helper that distributes **Uang Bulanan** across categories by percentage while reserving at least 20% for savings.
_Avoid_: Alokasi Otomatis (Pure Rust Engine)

**Target Tabungan** *(EN: Saving Goal)*:
A named savings objective linked to a specific **Akun Tabungan**, whose progress is calculated from **Pindah Dana** deposits and withdrawals.
_Avoid_: Goal terhubung, Linked saving goal

### Recording & Assistant

**Catat** *(EN: Log / Record)*:
The primary action to enter a new expense, income, or **Pindah Dana** into Fintel.
_Avoid_: Transaksi Baru (when covering transfers too), Input data

**Asisten AI** *(EN: AI Assistant)*:
The local Ollama-powered chat interface that parses plain-language notes into draft transactions or savings deposits for user confirmation, and summarizes monthly spending habits.
_Avoid_: AI Chat, Bot keuangan, Saran cerdas AI

**Utang & Piutang** *(EN: Debts & Receivables)*:
Tracked loans owed to others (**Utang** / Payable) or owed by others (**Piutang** / Receivable), optionally with a due date and one-click settlement into an **Akun**.
_Avoid_: Pinjaman, Tagihan personal
