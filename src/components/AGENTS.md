- Signature and per-app manuals open from AppHeader's main menu (manualApp), since they serve every app.
- Supply report and approval editors reuse the same conversation; explicit recipients come from an order-scoped authorized RPC and the insert guard validates recipients without changing legacy questions.
- Code and personal tasks share ImageAttachmentField for gallery, drop, paste and temporary thumbnails; persistence and attachment authorization remain in each caller.
- PendingGroups owns its heading and grouping controls, and TodoSection renders one shared toolbar; this prevents divergent portal/Central headers and duplicate dialogs.
- FilterColumn may provide a scoped filter renderer that writes existing ColumnFilterValue conditions; combined filtering and exports keep using the same source rows.
- Code completion resolves the live CDE confirm look explicitly, preserving its scoped border exception and descriptive label without changing lifecycle guards.
- Portal and app headers share HeaderMenu entries from CDE; mobile uses a bottom Sheet and desktop a Popover, preserving identical visibility and actions without duplicate menu lists.
- Code editors initialize drafts by ticket identity, not refreshed row objects; progress saves reject unsent conversation text and verify returned rows, avoiding silent draft loss and false success.
- Code selection keeps only the ticket ID and resolves the live query row; confirmed saves replace the cached row before refresh/close to prevent stale status and reopened dialogs.
- Survey visit completion uses an explicit real end time and a status-scoped verified update after pending saves flush; only the visit closes, preserving point status, pending fields and original technical timestamps.
- Supply reimbursements carry per-item allocation (alloc/cost center/project/client/tag); submission groups items by identical classification into separate orders sharing request_group_id, so profitability and Spend receipt guards stay per order.
- Supply detail rows have module-stable component identity so query refreshes cannot remount dialogs, refetch endlessly or lose editing state; mobile table cards omit only their enclosing table border.
- PendingAppBadgeSync observes the shared personal pending query once at root; installed-app permission is requested only from the menu tap, and zero/sign-out clear the badge without push workers or offline caches.

- HeaderMenu ignores action bindings; ERP manual shares JSON with PDF and opens by fallback.

- Supply approval screens share mounted collapsible presentation rows; decisions keep their existing guarded actions and classification/filter sources.
- Registration tables opt into collapsibleRecords; retain mounted cells and dialog identity for drafts/exports, leaving unrelated tables unchanged.
- RegistrationCard keeps form/list children mounted while hiding content, with header actions targeting the existing form IDs; disclosure never resets drafts or changes submission permissions.
- BuyerQueue groups records inside one OrdersTable so filters, sorting, exports and expansion share all visible orders without repeated group toolbars.
