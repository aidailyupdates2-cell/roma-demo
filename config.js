/* Zugangsdaten des Supabase-Projekts (Project Settings > API).
   Der "anon public" Key ist für den Browser gedacht und darf öffentlich sein.
   Bleiben die Werte leer, speichert die Seite Bestellungen nur im jeweiligen Browser. */
window.ROMA_CONFIG = {
  supabaseUrl: 'https://lkalivcfxklhgsxrhopq.supabase.co',
  supabaseAnonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImxrYWxpdmNmeGtsaGdzeHJob3BxIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY4MzA4NTUsImV4cCI6MjExMjQwNjg1NX0.OQYIYBx2qw2Ngsn7CJ-K4auIUYDzrmjqj-3VrqqATlY',
  /* Demo: Bestellungen rund um die Uhr erlauben, unabhängig von den Öffnungszeiten. Für den echten Betrieb auf false setzen. */
  demoJederzeit: true,
  /* Handynummer per SMS-Code bestätigen (Supabase Auth > Phone mit Twilio). 'demo' = Code erscheint auf dem Bildschirm, keine echte SMS. false = ohne Bestätigung. */
  smsOtp: 'demo'
};
