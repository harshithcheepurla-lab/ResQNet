-- Optional directory records matching src/data/resources.ts.
-- Facility locations are source-attributed. Demo shelter points are not real service sites.
insert into public.hospitals(name,address,city,state,country,latitude,longitude,contact,services,available_services,verified,verification_status,last_verified_at,location_source,is_demo)
select 'Government General Hospital','Hanumanpet, Vijayawada, Andhra Pradesh 520003','Vijayawada','Andhra Pradesh','India',16.5130963,80.6187886,null,'{"Hospital directory entry"}','{"Hospital directory entry"}',true,'verified_location','2026-12-03T00:00:00Z','OpenGovernmentData location listing; address cross-checked with AP DME Citizen Charter',false
where not exists(select 1 from public.hospitals where name='Government General Hospital' and city='Vijayawada');
insert into public.hospitals(name,address,city,state,country,latitude,longitude,contact,services,available_services,verified,verification_status,last_verified_at,location_source,is_demo)
select 'All India Institute of Medical Sciences, Mangalagiri','AIIMS MG Campus, Mangalagiri, Andhra Pradesh 522503','Mangalagiri','Andhra Pradesh','India',16.444336,80.580481,null,'{"Hospital directory entry"}','{"Hospital directory entry"}',true,'verified_location','2026-12-03T00:00:00Z','AIIMS Mangalagiri official facility report GPS coordinates',false
where not exists(select 1 from public.hospitals where name='All India Institute of Medical Sciences, Mangalagiri');
insert into public.shelters(name,address,city,state,country,latitude,longitude,contact,services,available_services,verified,verification_status,last_verified_at,location_source,is_demo)
select 'DEMO DATA — Relief Coordination Point A','Simulated location near Bhavanipuram, Vijayawada','Vijayawada','Andhra Pradesh','India',16.535,80.605,null,'{"Demonstration shelter point"}','{"Demonstration shelter point"}',false,'demo_data',null,'Fictional ResQNet scenario record',true
where not exists(select 1 from public.shelters where name='DEMO DATA — Relief Coordination Point A');
insert into public.shelters(name,address,city,state,country,latitude,longitude,contact,services,available_services,verified,verification_status,last_verified_at,location_source,is_demo)
select 'DEMO DATA — Community Support Point B','Simulated location near Moghalrajpuram, Vijayawada','Vijayawada','Andhra Pradesh','India',16.51,80.62,null,'{"Demonstration relief point"}','{"Demonstration relief point"}',false,'demo_data',null,'Fictional ResQNet scenario record',true
where not exists(select 1 from public.shelters where name='DEMO DATA — Community Support Point B');
insert into public.shelters(name,address,city,state,country,latitude,longitude,contact,services,available_services,verified,verification_status,last_verified_at,location_source,is_demo)
select 'DEMO DATA — Safe Gathering Point C','Simulated location near Gunadala, Vijayawada','Vijayawada','Andhra Pradesh','India',16.53,80.65,null,'{"Demonstration safe-zone point"}','{"Demonstration safe-zone point"}',false,'demo_data',null,'Fictional ResQNet scenario record',true
where not exists(select 1 from public.shelters where name='DEMO DATA — Safe Gathering Point C');
