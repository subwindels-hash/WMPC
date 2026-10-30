# Category artwork — sources needed

183 source images produce the 214 committed artwork files
(31 department cards + 31 landing banners + 152 subcategory cards).

**Staged now:** 0 · **Still needed:** 183

## How to supply them

1. Put one image per row below in `tools/category-images/raw/` (git-ignored), named exactly
   `<slug>.jpg`, `<slug>.png` or `<slug>.webp` — the slug in the first column.
2. Run `npm --prefix backend run categories:images` — each source is cover-cropped (never
   stretched) to WebP at the presentation size and recorded in
   `tools/category-images/artwork-manifest.json` with its source, licence and hash.
3. Run `npm --prefix backend run categories:verify` — fails until every target exists, is WebP,
   is exactly 800×600 (cards) or 1440×540 (banners) and is between 512 B and 400 KB.

## Source requirements

- Cards: at least 800×600, ideally 1600×1200 or larger. Subject centred, no text baked in,
  no watermark, no border.
- Banners: built from the department's own source, so a department image with headroom at the
  top and bottom crops best at 1440×540.
- Licence: anything you hold rights to. Record the licence per file in the manifest if it is
  not your own photography (the build script keeps a `licence` field for this).
- One subject per category — a generic "shopping" photo reused across departments is exactly
  what this catalogue avoids.

Child categories (tier 3, 762 of them) need **no** artwork: they render as text chips and inherit the
nearest ancestor's photograph through `resolveCategoryImage()`.

## Requests by department

### Electronics

| Staged | Slug (filename) | Category | Tier | Subject to show | Builds |
| --- | --- | --- | --- | --- | --- |
| ❌ | `electronics` | Electronics | Department | Phones, computers, televisions, cameras, audio and smart devices from verified electronics vendors. | `electronics/department.webp (800×600) + electronics/banner.webp (1440×540)` |
| ❌ | `mobile-phones-tablets` | Mobile Phones & Tablets | Subcategory | Smartphones, feature phones, tablets and the accessories that keep them running. | `electronics/mobile-phones-tablets.webp (800×600)` |
| ❌ | `computers-laptops` | Computers & Laptops | Subcategory | Laptops, desktops, monitors, printers and networking gear for home and office. | `electronics/computers-laptops.webp (800×600)` |
| ❌ | `tv-audio-video` | TV, Audio & Video | Subcategory | Televisions, speakers, headphones and home theatre systems for every budget. | `electronics/tv-audio-video.webp (800×600)` |
| ❌ | `cameras-photography` | Cameras & Photography | Subcategory | Digital cameras, lenses, drones and the lighting and support gear behind them. | `electronics/cameras-photography.webp (800×600)` |
| ❌ | `gaming-consoles` | Gaming & Consoles | Subcategory | Consoles, games, controllers and gaming PCs for casual and competitive play. | `electronics/gaming-consoles.webp (800×600)` |
| ❌ | `smart-home-wearables` | Smart Home & Wearables | Subcategory | Smart watches, fitness trackers, smart speakers and connected home devices. | `electronics/smart-home-wearables.webp (800×600)` |

### Fashion & Clothing

| Staged | Slug (filename) | Category | Tier | Subject to show | Builds |
| --- | --- | --- | --- | --- | --- |
| ❌ | `fashion` | Fashion & Clothing | Department | Women's, men's and kids' clothing, traditional wear, fabrics and fashion accessories. | `fashion/department.webp (800×600) + fashion/banner.webp (1440×540)` |
| ❌ | `womens-clothing` | Women's Clothing | Subcategory | Dresses, tops, skirts, trousers and traditional styles for women. | `fashion/womens-clothing.webp (800×600)` |
| ❌ | `mens-clothing` | Men's Clothing | Subcategory | Shirts, trousers, suits, kaftans and everyday menswear. | `fashion/mens-clothing.webp (800×600)` |
| ❌ | `kids-clothing` | Kids' Clothing | Subcategory | Boys', girls' and toddler clothing, including school uniforms and sets. | `fashion/kids-clothing.webp (800×600)` |
| ❌ | `fashion-accessories` | Fashion Accessories | Subcategory | Belts, hats, scarves, gloves and sunglasses that finish an outfit. | `fashion/fashion-accessories.webp (800×600)` |
| ❌ | `fabrics-textiles` | Fabrics & Textiles | Subcategory | Ankara, lace, aso oke and linings sold by the yard for tailors and families. | `fashion/fabrics-textiles.webp (800×600)` |

### Shoes & Footwear

| Staged | Slug (filename) | Category | Tier | Subject to show | Builds |
| --- | --- | --- | --- | --- | --- |
| ❌ | `shoes-footwear` | Shoes & Footwear | Department | Sneakers, formal shoes, boots, sandals and safety footwear for men, women and kids. | `shoes-footwear/department.webp (800×600) + shoes-footwear/banner.webp (1440×540)` |
| ❌ | `mens-shoes` | Men's Shoes | Subcategory | Sneakers, formal shoes, loafers, boots and sandals for men. | `shoes-footwear/mens-shoes.webp (800×600)` |
| ❌ | `womens-shoes` | Women's Shoes | Subcategory | Heels, flats, sneakers, boots and sandals for women. | `shoes-footwear/womens-shoes.webp (800×600)` |
| ❌ | `kids-shoes` | Kids' Shoes | Subcategory | School shoes, sneakers, sandals and first walkers for children. | `shoes-footwear/kids-shoes.webp (800×600)` |
| ❌ | `sports-safety-footwear` | Sports & Safety Footwear | Subcategory | Running shoes, football boots and certified safety boots for work sites. | `shoes-footwear/sports-safety-footwear.webp (800×600)` |
| ❌ | `shoe-care-accessories` | Shoe Care & Accessories | Subcategory | Insoles, polish, laces and storage that extend the life of footwear. | `shoes-footwear/shoe-care-accessories.webp (800×600)` |

### Bags, Luggage & Accessories

| Staged | Slug (filename) | Category | Tier | Subject to show | Builds |
| --- | --- | --- | --- | --- | --- |
| ❌ | `bags-luggage` | Bags, Luggage & Accessories | Department | Handbags, backpacks, briefcases, suitcases and leather goods for work and travel. | `bags-luggage/department.webp (800×600) + bags-luggage/banner.webp (1440×540)` |
| ❌ | `handbags-wallets` | Handbags & Wallets | Subcategory | Totes, clutches, crossbody bags, wallets and purses. | `bags-luggage/handbags-wallets.webp (800×600)` |
| ❌ | `backpacks-briefcases` | Backpacks & Briefcases | Subcategory | School backpacks, laptop bags and office briefcases. | `bags-luggage/backpacks-briefcases.webp (800×600)` |
| ❌ | `luggage-travel-bags` | Luggage & Travel Bags | Subcategory | Suitcases, cabin bags, duffels and travel organisers. | `bags-luggage/luggage-travel-bags.webp (800×600)` |
| ❌ | `leather-goods-mens-bags` | Leather Goods & Men's Bags | Subcategory | Messenger bags, leather belts, key holders and handcrafted leather goods. | `bags-luggage/leather-goods-mens-bags.webp (800×600)` |

### Watches & Jewellery

| Staged | Slug (filename) | Category | Tier | Subject to show | Builds |
| --- | --- | --- | --- | --- | --- |
| ❌ | `watches-jewellery` | Watches & Jewellery | Department | Watches, fine and fashion jewellery, and traditional coral and bead work. | `watches-jewellery/department.webp (800×600) + watches-jewellery/banner.webp (1440×540)` |
| ❌ | `watches` | Watches | Subcategory | Men's, women's, smart and luxury watches with straps and boxes. | `watches-jewellery/watches.webp (800×600)` |
| ❌ | `fine-jewellery` | Fine Jewellery | Subcategory | Gold, silver and gemstone necklaces, earrings, rings and bracelets. | `watches-jewellery/fine-jewellery.webp (800×600)` |
| ❌ | `fashion-jewellery` | Fashion & Costume Jewellery | Subcategory | Everyday plated and beaded pieces, anklets, brooches and body jewellery. | `watches-jewellery/fashion-jewellery.webp (800×600)` |
| ❌ | `traditional-beads-coral` | Traditional Beads & Coral | Subcategory | Coral beads, waist beads and traditional sets for ceremonies. | `watches-jewellery/traditional-beads-coral.webp (800×600)` |

### Beauty & Personal Care

| Staged | Slug (filename) | Category | Tier | Subject to show | Builds |
| --- | --- | --- | --- | --- | --- |
| ❌ | `beauty-personal-care` | Beauty & Personal Care | Department | Skincare, makeup, hair care, wigs, fragrances and personal hygiene products. | `beauty-personal-care/department.webp (800×600) + beauty-personal-care/banner.webp (1440×540)` |
| ❌ | `skincare` | Skincare | Subcategory | Cleansers, serums, moisturisers, sunscreen and body care for every skin type. | `beauty-personal-care/skincare.webp (800×600)` |
| ❌ | `makeup` | Makeup | Subcategory | Foundation, lip products, eye makeup and professional brushes. | `beauty-personal-care/makeup.webp (800×600)` |
| ❌ | `hair-wigs-extensions` | Hair, Wigs & Extensions | Subcategory | Human hair and synthetic wigs, weaves, braids and hair care products. | `beauty-personal-care/hair-wigs-extensions.webp (800×600)` |
| ❌ | `fragrances-deodorants` | Fragrances & Deodorants | Subcategory | Perfumes for her and him, body sprays, oils and deodorants. | `beauty-personal-care/fragrances-deodorants.webp (800×600)` |
| ❌ | `personal-hygiene-grooming` | Personal Hygiene & Grooming | Subcategory | Bath and body care, oral hygiene, shaving and grooming essentials. | `beauty-personal-care/personal-hygiene-grooming.webp (800×600)` |

### Home & Living

| Staged | Slug (filename) | Category | Tier | Subject to show | Builds |
| --- | --- | --- | --- | --- | --- |
| ❌ | `home-living` | Home & Living | Department | Furniture, décor, bedding, lighting, cleaning supplies and home improvement hardware. | `home-living/department.webp (800×600) + home-living/banner.webp (1440×540)` |
| ❌ | `furniture` | Furniture | Subcategory | Sofas, beds, dining sets, office furniture and storage solutions. | `home-living/furniture.webp (800×600)` |
| ❌ | `home-decor` | Home Décor | Subcategory | Wall art, rugs, mirrors, curtains and decorative accents. | `home-living/home-decor.webp (800×600)` |
| ❌ | `bedding-bath` | Bedding & Bath | Subcategory | Bedsheets, duvets, pillows, towels and bathroom textiles. | `home-living/bedding-bath.webp (800×600)` |
| ❌ | `lighting` | Lighting | Subcategory | Ceiling lights, lamps, outdoor lighting, bulbs and fittings. | `home-living/lighting.webp (800×600)` |
| ❌ | `cleaning-laundry` | Cleaning & Laundry | Subcategory | Detergents, cleaning tools, air fresheners and laundry care. | `home-living/cleaning-laundry.webp (800×600)` |
| ❌ | `home-improvement-hardware` | Home Improvement & Hardware | Subcategory | Hand and power tools, paints, plumbing and electrical fittings. | `home-living/home-improvement-hardware.webp (800×600)` |

### Kitchen & Dining

| Staged | Slug (filename) | Category | Tier | Subject to show | Builds |
| --- | --- | --- | --- | --- | --- |
| ❌ | `kitchen-dining` | Kitchen & Dining | Department | Cookware, bakeware, tableware, kitchen storage and everyday cooking tools. | `kitchen-dining/department.webp (800×600) + kitchen-dining/banner.webp (1440×540)` |
| ❌ | `cookware-bakeware` | Cookware & Bakeware | Subcategory | Pots, pans, pressure cookers, baking dishes and cooking utensils. | `kitchen-dining/cookware-bakeware.webp (800×600)` |
| ❌ | `dining-tableware` | Dining & Tableware | Subcategory | Plates, cutlery, glassware and serving dishes for everyday and events. | `kitchen-dining/dining-tableware.webp (800×600)` |
| ❌ | `kitchen-storage-organisation` | Kitchen Storage & Organisation | Subcategory | Airtight containers, jars, racks and pantry organisers. | `kitchen-dining/kitchen-storage-organisation.webp (800×600)` |
| ❌ | `kitchen-tools-gadgets` | Kitchen Tools & Gadgets | Subcategory | Knives, graters, measuring tools and manual kitchen gadgets. | `kitchen-dining/kitchen-tools-gadgets.webp (800×600)` |

### Appliances

| Staged | Slug (filename) | Category | Tier | Subject to show | Builds |
| --- | --- | --- | --- | --- | --- |
| ❌ | `appliances` | Appliances | Department | Large and small home appliances, comfort appliances, personal care devices and spare parts. | `appliances/department.webp (800×600) + appliances/banner.webp (1440×540)` |
| ❌ | `large-home-appliances` | Large Home Appliances | Subcategory | Refrigerators, freezers, washing machines, cookers and air conditioners. | `appliances/large-home-appliances.webp (800×600)` |
| ❌ | `small-kitchen-appliances` | Small Kitchen Appliances | Subcategory | Blenders, microwaves, rice cookers, kettles and grills. | `appliances/small-kitchen-appliances.webp (800×600)` |
| ❌ | `home-comfort-appliances` | Home Comfort Appliances | Subcategory | Fans, water dispensers, air purifiers, heaters and dehumidifiers. | `appliances/home-comfort-appliances.webp (800×600)` |
| ❌ | `personal-care-appliances` | Personal Care Appliances | Subcategory | Hair dryers, straighteners, shavers, trimmers and electric toothbrushes. | `appliances/personal-care-appliances.webp (800×600)` |
| ❌ | `appliance-parts-service` | Appliance Parts & Service | Subcategory | Spare parts, voltage protection, installation and repair services. | `appliances/appliance-parts-service.webp (800×600)` |

### Grocery & Food

| Staged | Slug (filename) | Category | Tier | Subject to show | Builds |
| --- | --- | --- | --- | --- | --- |
| ❌ | `grocery-food` | Grocery & Food | Department | Fresh produce, grains, oils and spices, beverages, snacks and packaged pantry staples. | `grocery-food/department.webp (800×600) + grocery-food/banner.webp (1440×540)` |
| ❌ | `fresh-produce` | Fresh Produce | Subcategory | Vegetables, fruits, tubers and fresh herbs from local farms. | `grocery-food/fresh-produce.webp (800×600)` |
| ❌ | `rice-grains-beans` | Rice, Grains & Beans | Subcategory | Rice, beans, garri, flour, pasta and other pantry staples sold retail or in bags. | `grocery-food/rice-grains-beans.webp (800×600)` |
| ❌ | `oils-spices-condiments` | Oils, Spices & Condiments | Subcategory | Cooking oils, spices, seasonings, sauces and natural sweeteners. | `grocery-food/oils-spices-condiments.webp (800×600)` |
| ❌ | `beverages-drinks` | Beverages & Drinks | Subcategory | Water, soft drinks, juices, tea, coffee and alcoholic beverages. | `grocery-food/beverages-drinks.webp (800×600)` |
| ❌ | `snacks-confectionery` | Snacks & Confectionery | Subcategory | Biscuits, pastries, chips, chocolates, nuts and dried fruit. | `grocery-food/snacks-confectionery.webp (800×600)` |
| ❌ | `canned-packaged-food` | Canned & Packaged Foods | Subcategory | Canned goods, breakfast cereals, baby food and ready meals. | `grocery-food/canned-packaged-food.webp (800×600)` |

### Baby, Kids & Toys

| Staged | Slug (filename) | Category | Tier | Subject to show | Builds |
| --- | --- | --- | --- | --- | --- |
| ❌ | `baby-kids-toys` | Baby, Kids & Toys | Department | Baby care essentials, toys and games, kids' learning supplies and nursery furniture. | `baby-kids-toys/department.webp (800×600) + baby-kids-toys/banner.webp (1440×540)` |
| ❌ | `baby-care-essentials` | Baby Care Essentials | Subcategory | Diapers, wipes, baby food, bathing products and feeding accessories. | `baby-kids-toys/baby-care-essentials.webp (800×600)` |
| ❌ | `toys-games` | Toys & Games | Subcategory | Educational toys, dolls and figures, ride-ons, puzzles and outdoor play. | `baby-kids-toys/toys-games.webp (800×600)` |
| ❌ | `kids-school-learning` | Kids' School & Learning | Subcategory | School bags, kids' stationery, learning aids and reading materials. | `baby-kids-toys/kids-school-learning.webp (800×600)` |
| ❌ | `nursery-baby-furniture` | Nursery & Baby Furniture | Subcategory | Cribs, changing tables, strollers, carriers and safety gates. | `baby-kids-toys/nursery-baby-furniture.webp (800×600)` |

### Sports & Outdoors

| Staged | Slug (filename) | Category | Tier | Subject to show | Builds |
| --- | --- | --- | --- | --- | --- |
| ❌ | `sports-outdoors` | Sports & Outdoors | Department | Fitness and gym equipment, team sports gear, camping, cycling and water sports. | `sports-outdoors/department.webp (800×600) + sports-outdoors/banner.webp (1440×540)` |
| ❌ | `fitness-gym-equipment` | Fitness & Gym Equipment | Subcategory | Dumbbells, treadmills, home gym machines, yoga gear and resistance bands. | `sports-outdoors/fitness-gym-equipment.webp (800×600)` |
| ❌ | `team-sports` | Team Sports | Subcategory | Football, basketball, volleyball equipment, jerseys and team kits. | `sports-outdoors/team-sports.webp (800×600)` |
| ❌ | `outdoor-camping` | Outdoor & Camping | Subcategory | Tents, sleeping bags, camping cookware, hiking gear and torches. | `sports-outdoors/outdoor-camping.webp (800×600)` |
| ❌ | `cycling-skating` | Cycling & Skating | Subcategory | Bicycles, cycling accessories, skates, scooters and protective gear. | `sports-outdoors/cycling-skating.webp (800×600)` |
| ❌ | `swimming-water-sports` | Swimming & Water Sports | Subcategory | Swimwear, goggles, inflatables, snorkelling and pool equipment. | `sports-outdoors/swimming-water-sports.webp (800×600)` |

### Health & Wellness

| Staged | Slug (filename) | Category | Tier | Subject to show | Builds |
| --- | --- | --- | --- | --- | --- |
| ❌ | `health-wellness` | Health & Wellness | Department | Vitamins and supplements, medical supplies, pharmacy medicines, wellness devices and family planning. | `health-wellness/department.webp (800×600) + health-wellness/banner.webp (1440×540)` |
| ❌ | `vitamins-supplements` | Vitamins & Supplements | Subcategory | Multivitamins, sports nutrition, herbal supplements and immunity boosters. | `health-wellness/vitamins-supplements.webp (800×600)` |
| ❌ | `medical-supplies-equipment` | Medical Supplies & Equipment | Subcategory | First aid, monitors, thermometers, mobility aids and diagnostic kits. | `health-wellness/medical-supplies-equipment.webp (800×600)` |
| ❌ | `pharmacy-medicines` | Pharmacy & Medicines | Subcategory | Prescription medicines, over-the-counter drugs, pain relief and cold & flu care. | `health-wellness/pharmacy-medicines.webp (800×600)` |
| ❌ | `sexual-wellness-family-planning` | Sexual Wellness & Family Planning | Subcategory | Contraceptives, lubricants, wellness devices and discreet delivery. | `health-wellness/sexual-wellness-family-planning.webp (800×600)` |
| ❌ | `weight-management-wellness` | Weight Management & Wellness | Subcategory | Weight loss support, detox teas, scales and wellness devices. | `health-wellness/weight-management-wellness.webp (800×600)` |

### Automotive & Vehicles

| Staged | Slug (filename) | Category | Tier | Subject to show | Builds |
| --- | --- | --- | --- | --- | --- |
| ❌ | `automotive-vehicles` | Automotive & Vehicles | Department | Cars, motorcycles, spare parts, tyres and oils, accessories and auto services. | `automotive-vehicles/department.webp (800×600) + automotive-vehicles/banner.webp (1440×540)` |
| ❌ | `cars-vehicles` | Cars & Vehicles | Subcategory | New and used cars, trucks, vans, motorcycles, tricycles and buses. | `automotive-vehicles/cars-vehicles.webp (800×600)` |
| ❌ | `auto-parts-spares` | Auto Parts & Spares | Subcategory | Engine, brake, suspension, body and electrical parts for every make. | `automotive-vehicles/auto-parts-spares.webp (800×600)` |
| ❌ | `car-accessories-care` | Car Accessories & Care | Subcategory | Interior and exterior accessories, car audio, cleaning and detailing. | `automotive-vehicles/car-accessories-care.webp (800×600)` |
| ❌ | `tyres-batteries-oils` | Tyres, Batteries & Oils | Subcategory | Tyres and wheels, batteries, engine oils, lubricants and filters. | `automotive-vehicles/tyres-batteries-oils.webp (800×600)` |
| ❌ | `auto-services-tools` | Auto Services & Tools | Subcategory | Mechanic services, diagnostics, garage tools, towing and vehicle inspection. | `automotive-vehicles/auto-services-tools.webp (800×600)` |

### Books, Education & Stationery

| Staged | Slug (filename) | Category | Tier | Subject to show | Builds |
| --- | --- | --- | --- | --- | --- |
| ❌ | `books-education-stationery` | Books, Education & Stationery | Department | Books, courses and tutoring, office and school stationery, and art and learning supplies. | `books-education-stationery/department.webp (800×600) + books-education-stationery/banner.webp (1440×540)` |
| ❌ | `books` | Books | Subcategory | Fiction, non-fiction, academic textbooks, children's books and business titles. | `books-education-stationery/books.webp (800×600)` |
| ❌ | `courses-tutoring` | Courses & Tutoring | Subcategory | Online courses, certifications, private tutors and exam preparation. | `books-education-stationery/courses-tutoring.webp (800×600)` |
| ❌ | `office-school-stationery` | Office & School Stationery | Subcategory | Notebooks, pens, filing supplies, paper and printing consumables. | `books-education-stationery/office-school-stationery.webp (800×600)` |
| ❌ | `art-school-supplies` | Art & School Supplies | Subcategory | Paints, brushes, drawing materials and craft kits for schools and studios. | `books-education-stationery/art-school-supplies.webp (800×600)` |

### Art, Crafts & Collectibles

| Staged | Slug (filename) | Category | Tier | Subject to show | Builds |
| --- | --- | --- | --- | --- | --- |
| ❌ | `art-crafts-collectibles` | Art, Crafts & Collectibles | Department | Handmade crafts, fine art and prints, collectibles and antiques, and craft making supplies. | `art-crafts-collectibles/department.webp (800×600) + art-crafts-collectibles/banner.webp (1440×540)` |
| ❌ | `handmade-crafts` | Handmade Crafts | Subcategory | Baskets, pottery, wood carvings and textile crafts made by Nigerian artisans. | `art-crafts-collectibles/handmade-crafts.webp (800×600)` |
| ❌ | `fine-art-prints` | Fine Art & Prints | Subcategory | Original paintings, wall prints, posters, photography art and sculptures. | `art-crafts-collectibles/fine-art-prints.webp (800×600)` |
| ❌ | `collectibles-antiques` | Collectibles & Antiques | Subcategory | Coins, stamps, vintage items, memorabilia and certified antiques. | `art-crafts-collectibles/collectibles-antiques.webp (800×600)` |
| ❌ | `craft-supplies-diy` | Craft Supplies & DIY | Subcategory | Beads, jewellery making, fabric crafts, sewing supplies, resin and moulds. | `art-crafts-collectibles/craft-supplies-diy.webp (800×600)` |

### Industrial, Commercial & Scientific Equipment

| Staged | Slug (filename) | Category | Tier | Subject to show | Builds |
| --- | --- | --- | --- | --- | --- |
| ❌ | `industrial-commercial-scientific` | Industrial, Commercial & Scientific Equipment | Department | Industrial machinery, commercial and retail equipment, laboratory instruments, building materials and workwear. | `industrial-commercial-scientific/department.webp (800×600) + industrial-commercial-scientific/banner.webp (1440×540)` |
| ❌ | `industrial-machinery-tools` | Industrial Machinery & Tools | Subcategory | Power tools, welding equipment, generators, compressors and packaging machinery. | `industrial-commercial-scientific/industrial-machinery-tools.webp (800×600)` |
| ❌ | `commercial-retail-equipment` | Commercial & Retail Equipment | Subcategory | Shop fittings, POS systems, commercial refrigeration, signage and displays. | `industrial-commercial-scientific/commercial-retail-equipment.webp (800×600)` |
| ❌ | `scientific-laboratory-equipment` | Scientific & Laboratory Equipment | Subcategory | Laboratory instruments, glassware, testing equipment and lab safety supplies. | `industrial-commercial-scientific/scientific-laboratory-equipment.webp (800×600)` |
| ❌ | `construction-building-materials` | Construction & Building Materials | Subcategory | Cement, blocks, roofing, steel, tiles, plumbing and finishing materials. | `industrial-commercial-scientific/construction-building-materials.webp (800×600)` |
| ❌ | `workwear-safety-gear` | Workwear & Safety Gear | Subcategory | Coveralls, safety boots, gloves, helmets, harnesses and high-visibility wear. | `industrial-commercial-scientific/workwear-safety-gear.webp (800×600)` |

### Garden, Outdoor & Agriculture

| Staged | Slug (filename) | Category | Tier | Subject to show | Builds |
| --- | --- | --- | --- | --- | --- |
| ❌ | `garden-outdoor-agriculture` | Garden, Outdoor & Agriculture | Department | Farm equipment, seeds and fertilisers, livestock and poultry, gardening supplies and agricultural services. | `garden-outdoor-agriculture/department.webp (800×600) + garden-outdoor-agriculture/banner.webp (1440×540)` |
| ❌ | `farm-equipment-machinery` | Farm Equipment & Machinery | Subcategory | Tractors, planting and harvesting tools, irrigation systems and water pumps. | `garden-outdoor-agriculture/farm-equipment-machinery.webp (800×600)` |
| ❌ | `seeds-fertilisers-agro-inputs` | Seeds, Fertilisers & Agro Inputs | Subcategory | Crop seeds, fertilisers, pesticides, herbicides and animal feed. | `garden-outdoor-agriculture/seeds-fertilisers-agro-inputs.webp (800×600)` |
| ❌ | `livestock-poultry` | Livestock & Poultry | Subcategory | Poultry, goats, sheep, cattle, pigs, fish and verified livestock listings. | `garden-outdoor-agriculture/livestock-poultry.webp (800×600)` |
| ❌ | `gardening-landscaping` | Gardening & Landscaping | Subcategory | Garden tools, plants and flowers, pots and planters, and lawn care. | `garden-outdoor-agriculture/gardening-landscaping.webp (800×600)` |
| ❌ | `agricultural-services-produce` | Agricultural Services & Produce | Subcategory | Farm labour, agro consulting, storage, processing and raw produce wholesale. | `garden-outdoor-agriculture/agricultural-services-produce.webp (800×600)` |

### Pet Supplies

| Staged | Slug (filename) | Category | Tier | Subject to show | Builds |
| --- | --- | --- | --- | --- | --- |
| ❌ | `pet-supplies` | Pet Supplies | Department | Food, toys, housing, health and grooming supplies for dogs, cats, birds, fish and small animals. | `pet-supplies/department.webp (800×600) + pet-supplies/banner.webp (1440×540)` |
| ❌ | `dog-supplies` | Dog Supplies | Subcategory | Dog food, leashes and collars, toys, beds and grooming products. | `pet-supplies/dog-supplies.webp (800×600)` |
| ❌ | `cat-supplies` | Cat Supplies | Subcategory | Cat food, litter and trays, toys, scratchers and grooming. | `pet-supplies/cat-supplies.webp (800×600)` |
| ❌ | `bird-small-animal-supplies` | Birds & Small Animals | Subcategory | Bird food and cages, rabbit and guinea pig supplies, feeders and toys. | `pet-supplies/bird-small-animal-supplies.webp (800×600)` |
| ❌ | `fish-aquarium-supplies` | Fish & Aquarium | Subcategory | Aquariums, fish food, filters, pumps and tank décor. | `pet-supplies/fish-aquarium-supplies.webp (800×600)` |
| ❌ | `pet-health-grooming` | Pet Health & Grooming | Subcategory | Vaccines and medications, flea and tick control, grooming tools and supplements. | `pet-supplies/pet-health-grooming.webp (800×600)` |

### Music, Movies & Entertainment

| Staged | Slug (filename) | Category | Tier | Subject to show | Builds |
| --- | --- | --- | --- | --- | --- |
| ❌ | `music-movies-entertainment` | Music, Movies & Entertainment | Department | Musical instruments, music and movie media, studio and DJ equipment, and event entertainment services. | `music-movies-entertainment/department.webp (800×600) + music-movies-entertainment/banner.webp (1440×540)` |
| ❌ | `musical-instruments` | Musical Instruments | Subcategory | Guitars, keyboards, drums, wind and brass instruments and strings. | `music-movies-entertainment/musical-instruments.webp (800×600)` |
| ❌ | `music-audio-media` | Music & Audio Media | Subcategory | Albums, vinyl records, digital downloads and streaming gift cards. | `music-movies-entertainment/music-audio-media.webp (800×600)` |
| ❌ | `movies-tv-media` | Movies & TV | Subcategory | DVDs, Blu-rays, box sets, Nollywood releases and streaming subscriptions. | `music-movies-entertainment/movies-tv-media.webp (800×600)` |
| ❌ | `studio-dj-stage-equipment` | Studio, DJ & Stage Equipment | Subcategory | Mixers, controllers, microphones, audio interfaces and stage lighting. | `music-movies-entertainment/studio-dj-stage-equipment.webp (800×600)` |
| ❌ | `event-entertainment-services` | Event & Entertainment Services | Subcategory | Event tickets, artists and performers, MCs, DJs and photo and video coverage. | `music-movies-entertainment/event-entertainment-services.webp (800×600)` |

### Digital Products & Software

| Staged | Slug (filename) | Category | Tier | Subject to show | Builds |
| --- | --- | --- | --- | --- | --- |
| ❌ | `digital-products` | Digital Products & Software | Department | Software licences, app subscriptions, eBooks, online courses, templates and web services delivered instantly. | `digital-products/department.webp (800×600) + digital-products/banner.webp (1440×540)` |
| ❌ | `software-licences` | Software & Licences | Subcategory | Operating systems, antivirus, productivity suites and business software keys. | `digital-products/software-licences.webp (800×600)` |
| ❌ | `apps-subscriptions-gift-codes` | Apps, Subscriptions & Gift Codes | Subcategory | App subscriptions, streaming services, gaming top-ups and gift card codes. | `digital-products/apps-subscriptions-gift-codes.webp (800×600)` |
| ❌ | `ebooks-digital-content` | eBooks & Digital Content | Subcategory | eBooks, audiobooks, stock media, graphics and ready-made templates. | `digital-products/ebooks-digital-content.webp (800×600)` |
| ❌ | `online-courses-certifications` | Online Courses & Certifications | Subcategory | Video courses, certification exam vouchers, tutorials and webinars. | `digital-products/online-courses-certifications.webp (800×600)` |
| ❌ | `web-digital-services` | Web & Digital Services | Subcategory | Websites and domains, hosting, digital design services and API integrations. | `digital-products/web-digital-services.webp (800×600)` |

### Services & Professional Services

| Staged | Slug (filename) | Category | Tier | Subject to show | Builds |
| --- | --- | --- | --- | --- | --- |
| ❌ | `services-professional` | Services & Professional Services | Department | Home and repair services, cleaning, professional and business services, beauty services, tech services and logistics. | `services-professional/department.webp (800×600) + services-professional/banner.webp (1440×540)` |
| ❌ | `home-repair-services` | Home & Repair Services | Subcategory | Electricians, plumbers, carpenters, painters and appliance repair. | `services-professional/home-repair-services.webp (800×600)` |
| ❌ | `cleaning-facility-services` | Cleaning & Facility Services | Subcategory | Home and office cleaning, fumigation, waste disposal and post-construction cleanup. | `services-professional/cleaning-facility-services.webp (800×600)` |
| ❌ | `professional-business-services` | Professional & Business Services | Subcategory | Legal, accounting, consulting, marketing, branding and recruitment services. | `services-professional/professional-business-services.webp (800×600)` |
| ❌ | `beauty-wellness-services` | Beauty & Wellness Services | Subcategory | Salons and barbers, spas, makeup artists, nail and lash technicians. | `services-professional/beauty-wellness-services.webp (800×600)` |
| ❌ | `tech-digital-services` | Tech & Digital Services | Subcategory | Software development, IT support, cloud and data services, and graphic design. | `services-professional/tech-digital-services.webp (800×600)` |
| ❌ | `logistics-transport-services` | Logistics & Transport Services | Subcategory | Haulage and delivery, moving and relocation, vehicle hire and courier services. | `services-professional/logistics-transport-services.webp (800×600)` |

### Food, Restaurants & Catering

| Staged | Slug (filename) | Category | Tier | Subject to show | Builds |
| --- | --- | --- | --- | --- | --- |
| ❌ | `food-restaurants-catering` | Food, Restaurants & Catering | Department | Restaurants and takeaway, catering, bakeries and desserts, local delicacies and meal plans. | `food-restaurants-catering/department.webp (800×600) + food-restaurants-catering/banner.webp (1440×540)` |
| ❌ | `restaurants-takeaway` | Restaurants & Takeaway | Subcategory | Local restaurants, fast food, grills, bukkas and continental kitchens. | `food-restaurants-catering/restaurants-takeaway.webp (800×600)` |
| ❌ | `catering-event-food` | Catering & Event Food | Subcategory | Party, wedding and corporate catering, small chops and buffet service. | `food-restaurants-catering/catering-event-food.webp (800×600)` |
| ❌ | `bakeries-desserts` | Bakeries & Desserts | Subcategory | Cakes, pastries, pies, bread, ice cream and custom celebration cakes. | `food-restaurants-catering/bakeries-desserts.webp (800×600)` |
| ❌ | `street-food-local-delicacies` | Street Food & Local Delicacies | Subcategory | Suya, akara, moi moi, pounded yam and soups and jollof rice dishes. | `food-restaurants-catering/street-food-local-delicacies.webp (800×600)` |
| ❌ | `meal-plans-food-subscriptions` | Meal Plans & Food Subscriptions | Subcategory | Weekly meal plans, office lunch subscriptions and diet and fitness meals. | `food-restaurants-catering/meal-plans-food-subscriptions.webp (800×600)` |

### Property & Real Estate

| Staged | Slug (filename) | Category | Tier | Subject to show | Builds |
| --- | --- | --- | --- | --- | --- |
| ❌ | `property-real-estate` | Property & Real Estate | Department | Residential property for sale and rent, commercial and industrial space, and property services. | `property-real-estate/department.webp (800×600) + property-real-estate/banner.webp (1440×540)` |
| ❌ | `residential-property-sale` | Residential Property for Sale | Subcategory | Houses, apartments, duplexes, bungalows and residential land for sale. | `property-real-estate/residential-property-sale.webp (800×600)` |
| ❌ | `property-rentals` | Property Rentals | Subcategory | Apartments, self-contain and studios, serviced apartments and short-lets. | `property-real-estate/property-rentals.webp (800×600)` |
| ❌ | `commercial-industrial-property` | Commercial & Industrial Property | Subcategory | Shops, offices, warehouses, industrial land, plazas and malls. | `property-real-estate/commercial-industrial-property.webp (800×600)` |
| ❌ | `property-services-development` | Property Services & Development | Subcategory | Estate developers, agents, valuation and survey, and property management. | `property-real-estate/property-services-development.webp (800×600)` |

### Travel & Tourism

| Staged | Slug (filename) | Category | Tier | Subject to show | Builds |
| --- | --- | --- | --- | --- | --- |
| ❌ | `travel-tourism` | Travel & Tourism | Department | Flights, hotels and bookings, tour packages, travel gear, and attraction and event tickets. | `travel-tourism/department.webp (800×600) + travel-tourism/banner.webp (1440×540)` |
| ❌ | `flights-hotels-bookings` | Flights, Hotels & Bookings | Subcategory | Domestic and international flights, hotels, airport transfers and visa help. | `travel-tourism/flights-hotels-bookings.webp (800×600)` |
| ❌ | `tour-packages-vacations` | Tour Packages & Vacations | Subcategory | Domestic tours, international packages, honeymoons and group travel. | `travel-tourism/tour-packages-vacations.webp (800×600)` |
| ❌ | `travel-gear-accessories` | Travel Gear & Accessories | Subcategory | Travel adapters, neck pillows, toiletry bags and luggage accessories. | `travel-tourism/travel-gear-accessories.webp (800×600)` |
| ❌ | `attractions-event-tickets` | Attractions & Event Tickets | Subcategory | Tourist attractions, concerts, festivals, theme parks and museums. | `travel-tourism/attractions-event-tickets.webp (800×600)` |

### Baby, Maternity & Family

| Staged | Slug (filename) | Category | Tier | Subject to show | Builds |
| --- | --- | --- | --- | --- | --- |
| ❌ | `baby-maternity-family` | Baby, Maternity & Family | Department | Maternity wear, pregnancy and postnatal care, breastfeeding supplies, family health and milestone gifts. | `baby-maternity-family/department.webp (800×600) + baby-maternity-family/banner.webp (1440×540)` |
| ❌ | `maternity-wear` | Maternity Wear | Subcategory | Maternity dresses, jeans and leggings, nursing tops and sleepwear. | `baby-maternity-family/maternity-wear.webp (800×600)` |
| ❌ | `pregnancy-postnatal-care` | Pregnancy & Postnatal Care | Subcategory | Prenatal vitamins, pregnancy tests, postpartum support and nursing care. | `baby-maternity-family/pregnancy-postnatal-care.webp (800×600)` |
| ❌ | `breastfeeding-feeding` | Breastfeeding & Feeding | Subcategory | Breast pumps, nursing pillows, bottles, sterilisers and milk storage. | `baby-maternity-family/breastfeeding-feeding.webp (800×600)` |
| ❌ | `family-health-safety` | Family Health & Safety | Subcategory | Baby monitors, child safety gear, family first aid and health plans. | `baby-maternity-family/family-health-safety.webp (800×600)` |
| ❌ | `family-milestones-gifts` | Family Milestones & Gifts | Subcategory | Baby shower gifts, naming ceremony items, family photo sessions and keepsakes. | `baby-maternity-family/family-milestones-gifts.webp (800×600)` |

### Security & Safety

| Staged | Slug (filename) | Category | Tier | Subject to show | Builds |
| --- | --- | --- | --- | --- | --- |
| ❌ | `security-safety` | Security & Safety | Department | Surveillance systems, alarms and access control, personal protection, fire safety and manned security services. | `security-safety/department.webp (800×600) + security-safety/banner.webp (1440×540)` |
| ❌ | `surveillance-security-systems` | Surveillance & Security Systems | Subcategory | CCTV cameras, DVR and NVR kits, video doorbells and monitoring systems. | `security-safety/surveillance-security-systems.webp (800×600)` |
| ❌ | `alarms-access-control` | Alarms & Access Control | Subcategory | Intruder alarms, smart locks, motion sensors, intercoms and panic buttons. | `security-safety/alarms-access-control.webp (800×600)` |
| ❌ | `personal-protection-defence` | Personal Protection & Defence | Subcategory | Pepper spray, personal alarms, protective clothing and safety vests. | `security-safety/personal-protection-defence.webp (800×600)` |
| ❌ | `fire-safety-emergency` | Fire Safety & Emergency | Subcategory | Fire extinguishers, smoke detectors, fire blankets and emergency kits. | `security-safety/fire-safety-emergency.webp (800×600)` |
| ❌ | `security-services-personnel` | Security Services & Personnel | Subcategory | Manned guarding, private investigation, escort services and security consulting. | `security-safety/security-services-personnel.webp (800×600)` |

### Gifts, Parties & Occasions

| Staged | Slug (filename) | Category | Tier | Subject to show | Builds |
| --- | --- | --- | --- | --- | --- |
| ❌ | `gifts-parties-occasions` | Gifts, Parties & Occasions | Department | Gifts for her and him, party supplies and décor, wedding and occasion items, hampers and festive goods. | `gifts-parties-occasions/department.webp (800×600) + gifts-parties-occasions/banner.webp (1440×540)` |
| ❌ | `gifts-for-her-him` | Gifts for Her & Him | Subcategory | Gift hampers, personalised gifts, gift cards, flowers and bouquets. | `gifts-parties-occasions/gifts-for-her-him.webp (800×600)` |
| ❌ | `party-supplies-decor` | Party Supplies & Décor | Subcategory | Balloons, banners, tableware, backdrops, candles and cake toppers. | `gifts-parties-occasions/party-supplies-decor.webp (800×600)` |
| ❌ | `weddings-occasions` | Weddings & Occasions | Subcategory | Traditional wedding items, bridal accessories, aso ebi fabrics and souvenirs. | `gifts-parties-occasions/weddings-occasions.webp (800×600)` |
| ❌ | `celebration-cakes-hampers` | Celebration Cakes & Hampers | Subcategory | Birthday cakes, anniversary gifts, corporate hampers and celebration packages. | `gifts-parties-occasions/celebration-cakes-hampers.webp (800×600)` |
| ❌ | `festive-seasonal` | Festive & Seasonal | Subcategory | Christmas décor and gifts, Eid and Ramadan items, New Year and Valentine's. | `gifts-parties-occasions/festive-seasonal.webp (800×600)` |

### Energy, Solar & Electrical

| Staged | Slug (filename) | Category | Tier | Subject to show | Builds |
| --- | --- | --- | --- | --- | --- |
| ❌ | `energy-solar-electrical` | Energy, Solar & Electrical | Department | Solar power systems, generators and power equipment, electrical wiring, energy-efficient lighting and renewable solutions. | `energy-solar-electrical/department.webp (800×600) + energy-solar-electrical/banner.webp (1440×540)` |
| ❌ | `solar-power-systems` | Solar Power Systems | Subcategory | Solar panels, inverters, batteries, charge controllers and complete kits. | `energy-solar-electrical/solar-power-systems.webp (800×600)` |
| ❌ | `generators-power-equipment` | Generators & Power Equipment | Subcategory | Petrol and diesel generators, portable power stations, stabilisers and UPS. | `energy-solar-electrical/generators-power-equipment.webp (800×600)` |
| ❌ | `electrical-wiring-accessories` | Electrical Wiring & Accessories | Subcategory | Cables and wires, switches and sockets, distribution boards and conduits. | `energy-solar-electrical/electrical-wiring-accessories.webp (800×600)` |
| ❌ | `energy-efficient-lighting` | Energy-Efficient Lighting | Subcategory | LED bulbs, solar street lights, floodlights and rechargeable lamps. | `energy-solar-electrical/energy-efficient-lighting.webp (800×600)` |
| ❌ | `renewable-energy-solutions` | Renewable Energy Solutions | Subcategory | Wind turbines, biogas systems, solar water heaters and energy audits. | `energy-solar-electrical/renewable-energy-solutions.webp (800×600)` |

### Religious & Spiritual Products

| Staged | Slug (filename) | Category | Tier | Subject to show | Builds |
| --- | --- | --- | --- | --- | --- |
| ❌ | `religious-spiritual` | Religious & Spiritual Products | Department | Christian and Islamic products, traditional spiritual items, worship media and religious occasion gifts. | `religious-spiritual/department.webp (800×600) + religious-spiritual/banner.webp (1440×540)` |
| ❌ | `christian-products` | Christian Products | Subcategory | Bibles, devotionals, rosaries, church furnishings and Christian apparel. | `religious-spiritual/christian-products.webp (800×600)` |
| ❌ | `islamic-products` | Islamic Products | Subcategory | Qur'an and Islamic books, prayer mats, tasbih, hijabs and perfume oils. | `religious-spiritual/islamic-products.webp (800×600)` |
| ❌ | `traditional-spiritual-items` | Traditional & Spiritual Items | Subcategory | Traditional beads and charms, incense and aromatics, and ritual supplies. | `religious-spiritual/traditional-spiritual-items.webp (800×600)` |
| ❌ | `worship-music-media-decor` | Worship Music, Media & Décor | Subcategory | Worship music and films, faith wall décor, frames and inspirational books. | `religious-spiritual/worship-music-media-decor.webp (800×600)` |
| ❌ | `religious-occasions-gifts` | Religious Occasions & Gifts | Subcategory | Pilgrimage supplies, ceremonial gifts, religious hampers and souvenirs. | `religious-spiritual/religious-occasions-gifts.webp (800×600)` |

### Additional Marketplace Departments

| Staged | Slug (filename) | Category | Tier | Subject to show | Builds |
| --- | --- | --- | --- | --- | --- |
| ❌ | `additional-marketplace` | Additional Marketplace Departments | Department | Wholesale and bulk trade, second-hand and refurbished goods, rentals and hire, marine and fishing, aviation and drones, and specialist niche markets. | `additional-marketplace/department.webp (800×600) + additional-marketplace/banner.webp (1440×540)` |
| ❌ | `wholesale-bulk-trade` | Wholesale & Bulk Trade | Subcategory | Wholesale groceries, bulk textiles, container loads and trade lots for resellers. | `additional-marketplace/wholesale-bulk-trade.webp (800×600)` |
| ❌ | `second-hand-refurbished` | Second-Hand & Refurbished | Subcategory | Used electronics, pre-owned fashion, refurbished appliances and thrift (okrika). | `additional-marketplace/second-hand-refurbished.webp (800×600)` |
| ❌ | `rentals-hire` | Rentals & Hire | Subcategory | Event equipment, vehicle, tool and machinery hire, and furniture rentals. | `additional-marketplace/rentals-hire.webp (800×600)` |
| ❌ | `marine-fishing-boating` | Marine, Fishing & Boating | Subcategory | Fishing gear, boats and canoes, marine engines, nets and safety at sea. | `additional-marketplace/marine-fishing-boating.webp (800×600)` |
| ❌ | `aviation-drone-equipment` | Aviation & Drone Equipment | Subcategory | Drones and UAVs, drone accessories, aviation parts and flight training. | `additional-marketplace/aviation-drone-equipment.webp (800×600)` |
| ❌ | `specialist-niche-markets` | Specialist & Niche Markets | Subcategory | Auctions and rare items, custom and handmade orders, and specialist dealer markets. | `additional-marketplace/specialist-niche-markets.webp (800×600)` |
