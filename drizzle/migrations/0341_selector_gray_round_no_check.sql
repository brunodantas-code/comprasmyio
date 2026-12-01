update public.cde_selected
   set variant_key = 'Checkbox|||rounded-full border-input data-[state=checked]:border-muted-foreground data-[state=checked]:bg-muted-foreground data-[state=checked]:text-background [&_svg]:hidden||'
 where group_key = 'fields_selector'
   and variant_key = 'Checkbox|||rounded-full border-input data-[state=checked]:border-muted-foreground data-[state=checked]:bg-muted-foreground data-[state=checked]:text-background||';