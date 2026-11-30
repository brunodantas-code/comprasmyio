ALTER POLICY cde_bank_logos_read ON storage.objects
TO authenticated
USING (
  bucket_id = 'cde-bank-logos'
  AND auth.uid() IS NOT NULL
  AND (
    public.is_erp_admin(auth.uid())
    OR public.can_manage_cash_flow(auth.uid())
    OR public.can_release_cash_flow(auth.uid())
  )
);
