# TD-06 · Adresa din codul QR exportat

Extinde scenariul Playwright din [TD-05](05-proprietar-client.md). Verifică fișierul SVG descărcat din [dialogul QR](../src/features/qr/QRDialog.tsx) cu un decodor local. Propunere de comandă `npm run test:qr`.

- [ ] Descarcă SVG-ul înainte de editare, redă-l ca imagine și decodează-l. Adresa coincide cu URL-ul public al meniului proprietarului.
- [ ] Redenumește localul și modifică un produs. Un al doilea export decodează la aceeași adresă.
- [ ] Deschide adresa din primul export într-o sesiune anonimă și verifică ambele modificări.
- [ ] Distinge în raport decodarea automată de proba separată cu camera unui telefon fizic.
