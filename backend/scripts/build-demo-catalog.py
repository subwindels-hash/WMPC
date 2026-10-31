import json,re
from pathlib import Path
R=Path(__file__).resolve().parents[2]; raw=json.load(open(R/'backend/prisma/demo/source-inventory.json'))
def slug(s): return re.sub(r'(^-|-$)','',re.sub(r'[^a-z0-9]+','-',s.lower()))
items=[]; byslug={}
def add(o,source,**kw):
 s=slug(o['name']); aliases=kw.pop('aliases',[])
 if s in byslug:
  p=byslug[s]; p['occurrences'].append({'source':source,'data':o}); return p
 o=dict(o);o['price']=float(o.get('price',o.get('unitPrice',0)) or 0)
 p=dict(key='wmpc-demo:'+s,slug=s,name=o['name'],price=o.get('price',o.get('unitPrice',0)),currency='NGN',stock=20,productType='PHYSICAL',vendor='Gadget World',image=None,category=['electronics'],specs={},occurrences=[{'source':source,'data':o}],tags=['demo'])
 p.update(kw); items.append(p); byslug[s]=p
 for a in aliases: byslug[slug(a)]=p
 return p
# Canonical taxonomy: department / category / child category.
C={
'phone':['electronics','Mobile Phones & Accessories','Smartphones'],
'audio':['electronics','Audio & Headphones','Portable Speakers'],
'headphones':['electronics','Audio & Headphones','Noise-Cancelling Headphones'],
'laptop':['electronics','Computers & Laptops','Ultrabooks'],
'camera':['electronics','Cameras & Photography','Action Cameras'],
'watch':['watches-jewellery','Smartwatches','Fitness Smartwatches'],
'gaming':['electronics','Gaming Consoles & Accessories','Game Controllers'],
'dress':['fashion','Women\'s Clothing','Dresses & Gowns'],
'suit':['fashion','Men\'s Clothing','Suits & Formal Wear'],
'fabric':['fashion','Traditional & African Wear','Ankara & Aso Ebi'],
'bag':['bags-luggage-accessories','Handbags','Leather Handbags'],
'clutch':['bags-luggage-accessories','Clutches','Evening Clutches'],
'perfume':['beauty-personal-care','Perfumes & Fragrances','Fragrance Gift Sets'],
'skincare':['beauty-personal-care','Skincare','Face Serums'],
'toy':['baby-kids-toys','Educational Toys','Wooden Learning Toys'],
'ebook':['digital-products','E-books & PDFs','Design & Craft Guides'],
'decor':['home-living','Home Decor','Seasonal Decorations'],
'lighting':['home-living','Lighting & Decorations','Decorative Lighting'],
'table':['kitchen-dining','Dinnerware','Table Linen'],
'furniture':['home-living','Living Room Furniture','Sofa Sets'],
'spice':['food-drinks','Spices & Seasonings','Suya & Grill Spices'],
'produce':['food-drinks','Fresh Vegetables','Mixed Vegetable Baskets'],
'hamper':['gifts-parties-occasions','Gift Hampers','Gourmet Gift Hampers'],
'chocolate':['food-drinks','Snacks & Confectionery','Chocolate Gift Boxes'],
'meal':['food-restaurants-catering','Nigerian Restaurants','Prepared Meals'],
'grill':['food-restaurants-catering','Fast Food','Grilled Meat & Suya'],
'salad':['food-restaurants-catering','Meal Preparation','Salads & Power Bowls'],
'juice':['food-restaurants-catering','Drinks & Smoothies','Fresh Juices'],
'chops':['food-restaurants-catering','Pastries & Desserts','Small Chops'],
'poultry':['garden-outdoor-agriculture','Livestock Equipment','Poultry & Day-Old Chicks'],
'seeds':['garden-outdoor-agriculture','Seeds & Seedlings','Crop Seeds'],
'flour':['food-drinks','Flour & Baking Ingredients','Cassava Flour'],
'eggs':['food-drinks','Eggs','Fresh Farm Eggs'],
'appliance':['appliances','Air Fryers','Basket Air Fryers'],
'fitness':['sports-outdoors','Exercise Accessories','Resistance Bands'],
'cookware':['kitchen-dining','Cookware','Cookware Sets'],
'backpack':['bags-luggage-accessories','School Bags','Children\'s Backpacks'],
'bulb':['home-living','Lighting & Decorations','LED Bulbs'],
'bottle':['kitchen-dining','Water Bottles & Flasks','Insulated Steel Bottles'],
'scarf':['fashion','Traditional & African Wear','Adire Scarves'],
'cleaning':['services-professional-services','Home Cleaning','Deep Cleaning'],
'plumbing':['services-professional-services','Plumbing Services','Leak & Pipe Repairs'],
'course':['digital-products','Online Courses','Tailoring & Fashion Design'],
'ticket':['gifts-parties-occasions','Event Tickets','Concert Tickets'],
'membership':['digital-products','Digital Guides','Seller Memberships'],
'web':['services-professional-services','Website Development','Business Websites'],
'consult':['services-professional-services','Business Consulting','Website Audits'],
'brand':['services-professional-services','Logo & Branding','Brand Identity'],
'photo':['services-professional-services','Photography','Event & Portrait Photography'],
'repair':['services-professional-services','Electronics Repairs','Phone & Laptop Repair'],
'ac':['services-professional-services','Appliance Repairs','Air Conditioner Service'],
'tutor':['services-professional-services','Education & Tutoring','Private Lessons'],
'auto':['services-professional-services','Automotive Repairs','Car Servicing'],
}
imgs={
'Samsung Galaxy S24 Ultra':'samsung-galaxy-s24-ultra.jpg','Sony WH-1000XM5':'sony-wh-1000xm5.jpg','MacBook Air M2':'macbook-air-m2.jpg','JBL Charge 5 Speaker':'jbl-charge-5.png',"Men's Smart Watch":'mens-smart-watch.png','Premium Leather Bag':'premium-leather-bag.jpg','Wireless Earbuds Pro':'wireless-earbuds-pro.png','4K Action Camera':'4k-action-camera.jpg','Apple Watch Series 9':'apple-watch-series-9.jpg','PlayStation 5 Controller':'ps5-controller.jpg','Ankara Print Midi Dress':'ankara-print-dress.jpg','Handcrafted Aso-Oke Clutch':'aso-oke-clutch.png','Luxury Eau de Parfum Set':'perfume-set.jpg','Wooden Educational Toy Set':'wooden-toy-set.jpg','Fashion Design Masterclass Ebook':'fashion-ebook.jpg','Elegant Evening Party Dress':'holiday-party-dress.jpg',"Men's Tailored Formal Suit":'mens-christmas-suit.jpg','Velvet Table Runner & Napkins':'velvet-table-runner.jpg','Warm White LED Fairy Lights':'warm-white-fairy-lights.jpg','Outdoor LED Light Projector':'christmas-light-projector.jpg','Artisan Suya Spice Gift Box':'suya-spice-box.jpg','Assorted Fresh Vegetable Basket':'fresh-vegetable-basket.png','Deluxe Gourmet Gift Hamper':'christmas-gift-hamper.jpg','Belgian Chocolate Assortment Box':'christmas-chocolate-box.jpg'}
marketcats=['phone','headphones','laptop','audio','watch','bag','audio','camera','watch','gaming','dress','clutch','perfume','toy','ebook','dress','suit','table','lighting','lighting','spice','produce','hamper','chocolate']
vendors=['Gadget World','Sound City','Gadget World','Sound City','FitNation','StyleHub Lagos','Sound City','Gadget World','Gadget World','Kids World','StyleHub Lagos','StyleHub Lagos','Luxury Scents','Kids World','Book Haven','StyleHub Lagos','StyleHub Lagos','Home Essentials','Decor Palace','Gadget World','Chef Zone','GreenGrocer NG','Festive Hampers NG','Sweet Treats NG']
for i,o in enumerate(raw['market']):
 p=add(o,'marketplace-home',category=C[marketcats[i]],vendor=vendors[i],image=imgs[o['name']],rating=o.get('rating'),featured=i<8,bestSeller=i<4)
 if o['name']=='Sony WH-1000XM5': p['image']='sony-wh-1000xm5.jpg';p['artworkNote']='Existing Sony-labeled asset is visually incorrect; replaced with product-accurate artwork before publication.'
for o in raw['commerce']:
 typ={'Jollof Rice & Grilled Chicken Meal':'meal','Fresh Vegetable Basket (Assorted)':'produce','Small Chops Party Pack (30 pcs)':'chops','Broiler Day-Old Chicks (50 pcs)':'poultry','Hybrid Maize Seeds (10kg Bag)':'seeds','Premium Home Cleaning (3hrs)':'cleaning'}[o['name']]
 im={'meal':'jollof-rice-grilled-chicken-meal.jpg','chops':'small-chops-party-pack.jpg','poultry':'broiler-day-old-chicks.jpg','seeds':'hybrid-maize-seeds.jpg'}.get(typ,slug(o['name'])+'.jpg')
 if typ=='produce': im='fresh-vegetable-basket.png'
 if typ=='cleaning': im='premium-home-cleaning.jpg'
 add(o,'commerce-home',category=C[typ],vendor=o['vendor']['vendor_profile']['business_name'],image=im,productType='SERVICE' if typ=='cleaning' else 'ANIMAL' if typ=='poultry' else 'PHYSICAL',stock=o['stock'])
# Seasonal aliases are the same catalog item, not a second product. Original seasonal prices stay in provenance.
aliases={0:'Apple Watch Series 9',1:'JBL Charge 5 Speaker',3:'Deluxe Gourmet Gift Hamper',4:'Warm White LED Fairy Lights',5:'Sony WH-1000XM5',7:'Luxury Eau de Parfum Set',8:'PlayStation 5 Controller',10:'Velvet Table Runner & Napkins',12:'Wooden Educational Toy Set',14:'Belgian Chocolate Assortment Box',16:'Elegant Evening Party Dress',17:"Men's Tailored Formal Suit",19:'Outdoor LED Light Projector'}
xmasimgs={2:'prelit-christmas-tree.jpg',6:'family-christmas-sweater-set.jpg',9:'christmas-ornament-set.jpg',11:'handmade-wreath.jpg',13:'christmas-cookie-kit.jpg',15:'celebration-drinks-pack.jpg',18:'christmas-stockings.jpg'}
for i,o in enumerate(raw['christmas']):
 if i in aliases:
  p=byslug[slug(aliases[i])];p['occurrences'].append({'source':'christmas-home','data':o});p['tags'].append('christmas');continue
 typ='decor' if i in [2,9,11,18] else 'dress' if i==6 else 'meal' if i==13 else 'chocolate' if i==15 else 'lighting'
 add(o,'christmas-home',category=C[typ],vendor=o['vendor']['vendor_profile']['business_name'],image=xmasimgs[i],stock=o['stock'],productType='PHYSICAL',tags=['demo','christmas'],salePrice=o.get('display_price'))
for o in raw['wholesale']:
 typ=['fabric','audio','cookware','flour','backpack','bulb'][next(i for i,z in enumerate(raw['wholesale']) if z['name']==o['name'])]
 add(o,'sourcing-home',category=C[typ],vendor=o['supplier'],image=['ankara-fabric.jpg','wireless-earbuds-pro.png','cookware-set.jpg','cassava-flour.jpg','school-backpack.jpg','led-bulb.jpg'][next(i for i,z in enumerate(raw['wholesale']) if z['name']==o['name'])],stock=o['availableQuantity'],minOrder=o['minOrder'],wholesalePrice=round(o['unitPrice']*(1-o['moqDiscount']/100),2),tags=['demo','wholesale'])
for o in raw['creators']:
 f=o['featuredProduct']; name=f['name']; typ='dress' if 'Ankara' in name else 'ebook' if 'Guide' in name else 'appliance' if 'Fryer' in name else 'fitness'
 add({'name':name,'price':float(f['price'])},'creator-featured',category=C[typ],vendor=o['name'],image=['ankara-print-dress.jpg','fashion-ebook.jpg','air-fryer.jpg','resistance-bands.jpg'][next(i for i,z in enumerate(raw['creators']) if z['name']==o['name'])],productType='DIGITAL' if typ=='ebook' else 'PHYSICAL')
for o in raw['services']:
 typ=['repair','cleaning','photo','ac','tutor','auto'][abs(o['id'])-1]
 add(dict(o,price={'repair':20000,'cleaning':25000,'photo':150000,'ac':35000,'tutor':15000,'auto':30000}[typ]),'service-directory',category=C[typ],vendor=o['provider'],image={'repair':'laptop-repair.jpg','cleaning':'premium-home-cleaning.jpg','photo':'photography.jpg','ac':'ac-service.jpg','tutor':'tutoring.jpg','auto':'car-service.jpg'}[typ],productType='SERVICE',priceIsSample=True)
foodimgs=[['jollof-rice-grilled-chicken-meal.jpg','egusi-pounded-yam.jpg','ofada-ayamase.jpg'],['beef-suya.jpg','chicken-suya.jpg','kilishi.jpg'],['chicken-quinoa-bowl.jpg','avocado-salad.jpg','ginger-pineapple-juice.jpg'],['amala-ewedu-gbegiri.jpg','moi-moi.jpg','efo-riro-semo.jpg']]
for vi,v in enumerate(raw['food']):
 for di,d in enumerate(v['dishes']):
  add(dict(d,name=d['name']), 'food-menu',category=C['juice' if 'juice' in d['name'] else 'salad' if vi==2 else 'grill' if vi==1 else 'meal'],vendor=v['name'],image=foodimgs[vi][di],stock=d['stock'],food={'vendor':v,'dish':d})
for name,price,im,typ,vendor in [('Vitamin C Serum',18500,'vitamin-c-serum.jpg','skincare','Glow Beauty'),('Farm Fresh Eggs (crate)',5500,'farm-eggs.jpg','eggs','AgroVet Farms'),('Home Essentials Sofa Set',350000,'sofa-set.jpg','furniture','Home Essentials'),('Jollof Rice Party Pack (serves 10)',28000,'jollof-party-pack.jpg','meal','Windels Demo Kitchen')]:
 add({'name':name,'price':price},'stories-and-backend-seed',category=C[typ],vendor=vendor,image=im,priceIsSample=typ=='furniture')
# Existing backend seed aliases, preserving their original prices in provenance.
for name,canonical in [('Ankara Print Dress','Ankara Print Midi Dress'),('Handwoven Aso Oke Clutch','Handcrafted Aso-Oke Clutch'),('Nigerian Fashion Design E-Book','Fashion Design Masterclass Ebook'),('Suya Spice Box','Artisan Suya Suya Spice Gift Box')]:
 p=byslug.get(slug(canonical)) or byslug[slug('Artisan Suya Spice Gift Box')];p['occurrences'].append({'source':'backend-seed','data':{'name':name}})
# Search demo catalog (the script remains a thin wrapper around the same importer).
search=[('Ankara Two-Piece Set',24500,'fabric','ankara-two-piece.jpg','PHYSICAL',12),('Adire Indigo Scarf',8500,'scarf','adire-scarf.jpg','PHYSICAL',30),('WMPC Steel Water Bottle 750ml',12.99,'bottle','steel-bottle.jpg','PHYSICAL',0),('Home Deep Cleaning (3-bedroom)',45000,'cleaning','premium-home-cleaning.jpg','SERVICE',8),('Plumbing Repair Visit',18000,'plumbing','plumbing.jpg','SERVICE',15),('Learn Tailoring: Beginner Course',35000,'course','tailoring-course.jpg','COURSE',100),('Detty December Concert — Regular Ticket',15000,'ticket','concert-ticket.jpg','EVENT_TICKET',250),('WMPC Seller Pro Membership (Monthly)',9900,'membership','website-development.jpg','SUBSCRIPTION',999)]
for n,pr,ty,im,pt,st in search:
 add({'name':n,'price':pr,'stock':st},'search-demo',category=C[ty],vendor='Windels Demo Store',image=im,productType=pt,stock=st,currency='USD' if ty=='bottle' else 'NGN',barcode={'fabric':'5901234123457','scarf':'96385074','bottle':'WMPC-SKU-0042'}.get(ty))
pro=[('Professional website development',250000,'web','website-development.jpg','Adaora Web Studio'),('Website consultation and technical audit',40000,'consult','website-development.jpg','Adaora Web Studio'),('Logo and brand identity design',120000,'brand','branding.jpg','Chidi Creative Studio'),('Plumbing repair and leak fixing',25000,'plumbing','plumbing.jpg','Emeka Plumbing Services'),('Deep home cleaning',35000,'cleaning','premium-home-cleaning.jpg','Sparkle Home Cleaning'),('Event and portrait photography',150000,'photo','photography.jpg','Bakare Lens Photography'),('Laptop repair and diagnostics',20000,'repair','laptop-repair.jpg','FixIt Laptop Clinic')]
for n,pr,ty,im,v in pro: add({'name':n,'price':pr},'professional-services',category=C[ty],vendor=v,image=im,productType='SERVICE')
# Complete category-appropriate, explicitly sample specifications; never claim unverified certifications.
specmap={
'phone':{'Display':'6.8-inch AMOLED','Model':'Galaxy S24 Ultra','Connectivity':'5G'},'headphones':{'Model':'WH-1000XM5','Type':'Over-ear wireless','Feature':'Active noise cancellation'},'laptop':{'Model':'MacBook Air M2','Processor':'Apple M2','Type':'Ultrabook'},'audio':{'Type':'Portable Bluetooth speaker','Use':'Indoor and outdoor audio'},'watch':{'Type':'Smartwatch','Compatibility':'Smartphone companion app'},'gaming':{'Platform':'PlayStation 5','Type':'Wireless controller'},
'dress':{'Material':'Ankara cotton or occasion fabric','Fit':'Tailored','Care':'Gentle wash; see garment label'},'suit':{'Fit':'Tailored','Care':'Dry clean recommended'},'fabric':{'Material':'Cotton wax print','Use':'Tailoring and traditional wear'},'bag':{'Material':'Leather','Type':'Handbag'},'clutch':{'Material':'Handwoven aso-oke','Type':'Evening clutch'},'perfume':{'Format':'Fragrance gift set','Use':'Personal fragrance'},'skincare':{'Format':'Face serum','Patch test':'Recommended before use'},'toy':{'Material':'Wood','Learning':'Shapes, counting and coordination','Supervision':'Adult supervision recommended'},'ebook':{'Format':'Digital reading sample','Delivery':'Vendor supplies licensed file before live sale'},
'decor':{'Use':'Seasonal home decoration','Placement':'Indoor unless vendor confirms outdoor rating'},'lighting':{'Light colour':'Warm white','Use':'Decorative lighting'},'table':{'Material':'Velvet','Includes':'Table runner and napkins','Care':'Gentle cleaning'},'furniture':{'Type':'Living-room sofa set','Assembly':'Confirm with vendor'},'spice':{'Cuisine':'Nigerian grilling','Format':'Suya spice gift box','Allergens':'Ask vendor for full ingredient list'},'produce':{'Contents':'Assorted seasonal vegetables','Storage':'Refrigerate fresh produce'},'hamper':{'Format':'Assorted gourmet gift hamper','Allergens':'Confirm contents with vendor'},'chocolate':{'Format':'Chocolate gift assortment','Storage':'Cool, dry place','Allergens':'May contain milk, nuts and soy'},
'meal':{'Cuisine':'Nigerian','Preparation':'Made to order','Allergens':'Confirm ingredients with kitchen'},'grill':{'Cuisine':'Nigerian','Preparation':'Grilled to order','Allergens':'Spice mix may contain peanuts'},'salad':{'Preparation':'Fresh to order','Storage':'Consume promptly'},'juice':{'Ingredients':'Ginger and pineapple','Storage':'Keep chilled'},'chops':{'Format':'Party snack pack','Preparation':'Freshly prepared'},'poultry':{'Breed':'Broiler','Age':'Day-old','Handling':'Brooder and veterinary care required'},'seeds':{'Crop':'Hybrid maize','Pack':'10 kg','Use':'Agricultural planting'},'flour':{'Ingredient':'Cassava','Pack':'25 kg wholesale bag'},'eggs':{'Type':'Fresh farm eggs','Pack':'One crate','Storage':'Keep cool'},
'appliance':{'Capacity':'5.5 L','Type':'Basket air fryer'},'fitness':{'Type':'Resistance band set','Use':'Home strength and mobility training'},'cookware':{'Material':'Stainless steel','Lot':'24 pieces'},'backpack':{'Type':'School backpack','Lot':'48 pieces'},'bulb':{'Type':'LED bulb','Lot':'200 pieces'},'bottle':{'Capacity':'750 ml','Material':'Double-walled stainless steel'},'scarf':{'Material':'Cotton','Dye':'Indigo adire'},
}
servicekeys={'cleaning','plumbing','web','consult','brand','photo','repair','ac','tutor','auto'}
for i,p in enumerate(items):
 if p['key']=='wmpc-demo:fashion-design-masterclass-ebook': p['productType']='DIGITAL'
 leaf=p['category'][-1]; group=next(k for k,v in C.items() if v==p['category'])
 p['specs']=specmap.get(group,{'Service type':leaf,'Scope':'As described; confirm details with provider','Booking':'Subject to provider availability'})
 p['sku']='DEMO-'+str(i+1).zfill(4);p['shortDescription']=p['name']+' — clearly identified sample marketplace listing.'
 p['description']=p['name']+'. This is a WMPC demonstration listing, not evidence of a real sale or a verified supplier. '+('The provider confirms scope, location and availability before booking. ' if p['productType']=='SERVICE' else 'Images are illustrative; the vendor must confirm the exact item, contents and availability before a live sale. ')+'Prices, stock and ratings shown for this listing are sample data. Replace the demo vendor and approve the listing before treating it as live inventory.'
 p['tags']=list(dict.fromkeys(p['tags']+p['category'][1:]+[p['productType'].lower()]))
 p['featured']=p.get('featured',False);p['bestSeller']=p.get('bestSeller',False)
 p['sampleRating']=p['occurrences'][0]['data'].get('rating',p.get('rating') or 4.6)
 p['sampleRatingCount']=p['occurrences'][0]['data'].get('reviews',p['occurrences'][0]['data'].get('rating_count',24))
 # Sellable options have their own stable SKU, price, stock and image.
 if p['productType'] in ['PHYSICAL','ANIMAL'] and group not in ['poultry','seeds','produce','eggs']:
  opts=[('Standard',0,60),('Extended pack',round(p['price']*.45,2),40)] if group in ['spice','chocolate','hamper','flour','cookware','backpack','bulb','toy'] else [('Small / standard',0,40),('Large / premium',round(p['price']*.12,2),60)] if group in ['dress','suit','scarf','fabric'] else [('Standard',0,100)]
  p['variations']=[{'name':n,'sku':p['sku']+'-'+str(j+1).zfill(2),'attributes':{'Package' if group in ['spice','chocolate','hamper','flour','cookware','backpack','bulb','toy'] else 'Size' if group in ['dress','suit','scarf','fabric'] else 'Configuration':n},'priceAdjustment':adj,'stock':round(p['stock']*pct/100),'image':p['image']} for j,(n,adj,pct) in enumerate(opts)]
 else:p['variations']=[]
 p['shipping']={'mode':'SERVICE' if p['productType']=='SERVICE' else 'DIGITAL' if p['productType'] in ['DIGITAL','COURSE','SUBSCRIPTION','EVENT_TICKET'] else 'LOCAL_DELIVERY' if group in ['meal','grill','salad','juice','chops','produce','eggs','poultry'] else 'COURIER','handlingDays':1,'returns':'Provider cancellation policy applies; contact vendor before booking.' if p['productType']=='SERVICE' else 'Digital sample: no returns once licensed content is delivered.' if p['productType'] in ['DIGITAL','COURSE','SUBSCRIPTION','EVENT_TICKET'] else 'Perishable: contact vendor immediately about quality issues.' if group in ['meal','grill','salad','juice','chops','produce','eggs','poultry'] else 'Report damaged or incorrect goods within 7 days; vendor confirms eligible returns.'}
# Write backend-only seed input; never imported by frontend.
(R/'backend/prisma/demo/catalog.json').write_text(json.dumps({'version':'2026-10-31.1','generatedFrom':'source-inventory.json plus audited backend demo seeds','products':items},indent=2))
print('canonical',len(items),'occurrences',sum(len(p['occurrences']) for p in items),'blocked',sum('blockedReason' in p for p in items))
