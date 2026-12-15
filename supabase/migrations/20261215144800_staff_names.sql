-- The administrator identifies members by display name when revoking access.
create unique index staff_display_names on qr_service.staff (venue, lower(name));
