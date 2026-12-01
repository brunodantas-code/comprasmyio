delete from public.cde_selected where group_key = 'fields_selector';

insert into public.cde_selected (group_key, variant_key, is_primary, screens, chosen_by)
values
 ('fields_selector', 'Checkbox|||||', true, '{}', '6ca0eff8-7393-47bc-9054-9001138bcbc2'),
 ('fields_selector', 'Checkbox|||rounded-full border-input data-[state=checked]:border-muted-foreground data-[state=checked]:bg-muted-foreground data-[state=checked]:text-background||', false, array['components/cash-flow/cash-register-tab.tsx','components/cash-flow/reconciliation-tab.tsx','components/cash-flow/settlement-tab.tsx'], '6ca0eff8-7393-47bc-9054-9001138bcbc2');