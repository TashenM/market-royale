-- Market Royale 1.0.2: the home and ladder tours ran on the pre-season placeholder screens and pointed at the wrong
-- things. Clear them so they show again, correctly, once Stage 1 is running.
update public.players set guide = guide - 'home' - 'ladder' where guide ? 'home' or guide ? 'ladder';
