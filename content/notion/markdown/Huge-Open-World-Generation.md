---
title: "Huge Open World Generation"
slug: "Huge-Open-World-Generation"
date: "2022-06-16"
updated: "2026-11-28"
category: "计算机图形学"
tags: ["UE5","Shader","开发笔记"]
summary: "World size About 1 million square meters realistic rendered flat world, 1000 * 1000 km. Work Scope Terrain and biome generation by voxel gra…"
cover: "https://app.notion.com/images/page-cover/nasa_the_blue_marble.jpg"
notionPageId: "ea6f2790-6a1f-4429-a442-23e9523cce9f"
---
# World size

About 1 million square meters realistic rendered flat world,  1000 * 1000 km.

# Work Scope

### Terrain and biome generation by voxel graph

![](/notion-assets/Huge-Open-World-Generation/42ff19f81cc9487bbc43b61b59708fe4.png)

### Auto landscape Material by multi-index collection

– Landscape auto-mapping based on the corner of the slope

– Triplanar (boxmapping) mapping, eliminating the texture stretching at vertical sides

– An opportunity to set up materials and models easily

– Handling of the painting process for different layers using a weight system

– Height-mask blending

– Tessellation and Displacement

– Material Layer Color-variations

### Foliage Spawner in voxel graph

Spawner by biomes, slope, height, curvature

### Ultra Dynamic Sky Intergrated

### Fluid Fuix Intergrated

### Spline Tools 

For river, road and scatter

# Biomes and tourism spot

25 turism spot in 12 Biomes zone

### Biomes

- Glacier
- Taiga
- Tundra
- Temperate Deciduous forest
- Temperate Rainforest
- Savanna
- Wetland
- Cold Desert
- Hot Desert
- Tropical Seasonal Forest
- Tropical Rainforest
### Tourism Spot

We wil provide HD heightmap for tourism spot, but we want a heightmap tools like what worldscape done for heightmap terrain edit. When we use voxel heightmap stamp, its not easy to edit a falloff edge to combine with voxel world. 

There’re some spot we have confirm as below:

01 Kangrinboqe Peak,  Tibet 31.068086410150073, 81.31181540122296

![](/notion-assets/Huge-Open-World-Generation/6851e8b5276c48dbb560b2ccc3d8695c.jpg)

02 Grand Canyon National Park, Arizon 36.09442207792618, -112.12060955149535

![](/notion-assets/Huge-Open-World-Generation/33271a8e70ea4b3ba9a1306b7e5fd9e9.png)

03 **Lavender Field, province**

![](/notion-assets/Huge-Open-World-Generation/c9388b0b87194f338cc82755a9c31d34.png)

04 Pulpit Rock, Preikestolen Norway 58.98679579216196, 6.188886564014399

![](/notion-assets/Huge-Open-World-Generation/aeb07c677b664ffebe6c999fe8071d27.png)

05 **Mount Roraima, Guyana 5.1307101855593436, -60.761957995022186**

![](/notion-assets/Huge-Open-World-Generation/087a992f23ed438aa040a210519a5b47.png)

06 Niagara Waterfall, Buffalo 43.08606069194447, -79.0728476079539

![](/notion-assets/Huge-Open-World-Generation/c131b12b511849ff8f3eb7b07cd050fb.png)

07 Ayers Hill，Australia  25.34643281743351, 131.03520046409633

![](/notion-assets/Huge-Open-World-Generation/c35ce463f8294db8870d814f1adb180f.png)

08 Hector Lake， Calgary  51.583882387284724, -116.35616243982182

![](/notion-assets/Huge-Open-World-Generation/dcfdbf8a89f34105b8efbfa361a30acb.png)

09 **Valley** **Lauterbrunnen , Swiss 46.59585673232776, 7.907670454968955**

![](/notion-assets/Huge-Open-World-Generation/716db774189e4a729e4920cfae9d7361.png)

10 Punkaharjun, Finland 61.77088130809891, 29.349125006792235

![](/notion-assets/Huge-Open-World-Generation/f1fac04b68bc460385004475cd336558.png)

11 Stone Forrest, China 27.71115473808518, 107.96523454729588

![](/notion-assets/Huge-Open-World-Generation/3580c4eda58143b8ba7d3538f1274951.png)

12 Guilin Landscape, China 25.26991268528406, 110.36136606646292

![](/notion-assets/Huge-Open-World-Generation/8230a4aba68d4502bea16a46e07bf86e.png)

13 **Hulunbuir Prairie, China** 48.10211062583345, 123.19373838128193

![](/notion-assets/Huge-Open-World-Generation/6c18e8bb5d454375983862ea2b415970.png)

#
