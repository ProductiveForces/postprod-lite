# Post Prod Lite — TODO

## In Progress
- [ ] Invite UI for second/third studio member (currently manual SQL insert into studio_members)
- [ ] Multi-studio-per-user (studio switcher) — deferred until needed
- [ ] UI Design
        - [ ] Style guide
- [ ] Line-level variance — bid qty vs billed qty per line
- [ ] Studio snapshot on invoice — freeze studio letterhead at issue

## Done (v2.1.0)
- [x] Studio tenancy: studios, studio_members, studio_id on 14 tables, RLS rewrite
- [x] Actualization: booking_id on invoices, Bill this booking, per-booking variance
- [x] Calendar feeds: user-scoped, per-artist + studio, publish/rotate/revoke
- [x] Half-day/full-day + multi-day duration with quantity
- [x] Additional resources on bookings
- [x] Service fees via dedicated rate card
- [x] Booking form duration helpers
- [x] Favicon
- [x] added TODO.md