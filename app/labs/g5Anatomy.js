// IDs correspond to the node names in scripts/import-bodyparts.py.
export const systems = {
 digestion:['입 → 인두·식도 → 위 → 작은창자 → 큰창자', {
   mouth:['입 · 이와 혀','#dd7979','이가 음식을 잘게 부수고 혀가 침과 섞어요.'],
   throat:['인두·식도','#efac76','삼킨 음식은 식도를 따라 위로 이동해요.'],
   stomach:['위','#ff9a91','위벽이 움직이며 음식을 위액과 섞어요.'],
   liver:['간','#ac5855','간에서 만든 쓸개즙은 작은창자에서 지방의 소화를 도와요.'],
   small:['작은창자','#f6ad75','녹말이 분해되어 생긴 포도당은 작은창자 벽을 지나 혈액으로 들어가요.'],
   large:['큰창자','#cc7289','남은 내용물에서 물을 더 흡수해요.'],
 }],
 circulation:['온몸 → 오른심장 → 폐 → 왼심장 → 온몸',{
   heart:['심장','#ec7265','심장이 수축하면 혈액이 나가요. 안쪽 판막이 역류를 막아요.'],
   cava:['대정맥','#629cec','온몸 → 대정맥 → 오른심장'],
   pulmonary:['폐동맥','#6fcdda','오른심장 → 폐동맥 → 폐'],
   veins:['폐정맥','#ffb484','폐 → 폐정맥 → 왼심장'],
   aorta:['대동맥','#e24047','왼심장 → 대동맥 → 온몸'],
 }],
 breathing:['들이쉴 때 기관 → 기관지 → 폐 · 내쉴 때는 반대 방향',{
   airway:['기관·기관지','#ffc488','기관이 두 갈래로 나뉘고 폐 속에서 더 가늘게 갈라져요.'],
   right:['오른폐','#f79495','오른폐는 세 부분으로 나뉘어요.'],
   left:['왼폐','#eb829f','왼폐는 두 부분으로 나뉘어요. 심장이 닿는 자리가 오목해요.'],
   diaphragm:['가로막','#c06450','숨을 들이쉴 때 가로막이 수축하며 아래로 내려가요.'],
 }],
 muscles:['오른팔 · 위팔 두 갈래근 수축 → 굽힘 · 세 갈래근 수축 → 폄',{
   humerus:['위팔뼈','#f5dfac','팔꿈치에서 아래팔의 두 뼈와 만나요.'],
   forearm:['아래팔뼈','#e9d5ad','노뼈와 자뼈가 팔꿈치에서 움직여요.'],
   elbow:['팔꿈치','#efca78','위팔뼈와 노뼈, 자뼈가 만나는 관절이에요.'],
   biceps:['위팔 두 갈래근','#ef7360','앞쪽 근육이 짧아지며 아래팔뼈를 당기면 팔이 굽혀져요.'],
   triceps:['위팔 세 갈래근','#bc5a7b','뒤쪽 근육이 짧아지며 아래팔뼈를 당기면 팔이 펴져요.'],
 }],
 excretion:['양쪽 콩팥 → 각각의 오줌관 → 방광 → 요도(생략)',{
   right:['오른콩팥','#dc7365','혈액에서 물과 작은 물질이 걸러져요. 혈구는 혈관에 남아요.'],
   left:['왼콩팥','#c65e58','두 콩팥 모두 걸러진 물의 대부분을 다시 혈액으로 보내요.'],
   ureters:['오줌관','#fac777','각 콩팥에서 만들어진 오줌이 별도의 관을 따라 방광으로 내려와요.'],
   bladder:['방광','#ec9196','방광에 모인 오줌은 나중에 요도를 통해 몸 밖으로 나가요.'],
 }],
}
export const apparatus = {
 digestion:['미시간 대학교 · 소화 활동','https://www.uofmhealth.org/camp-little-victors/diy-digestion-activity','지퍼백 속 과자를 부수는 활동에 공이, 깔때기, 스타킹과 눈금 그릇을 더했어요.'],
 circulation:['로런스 과학관 · Have a Heart','https://lawrencehallofscience.org/wp-content/uploads/2021/03/diy_hb_have_a_heart.pdf','병, 압착구, 빨대와 풍선 판막을 사용해요. 비교를 위해 출구 판막을 벌릴 수 있게 했어요.'],
 breathing:['보스턴 대학교 · 폐 모형','https://www.bu.edu/gk12/olga/lung_modeling.html','바닥을 자른 페트병에 풍선 두 개와 고무막을 고정하고 옆마개를 더했어요.'],
 muscles:['빅토리아 박물관 · 팔 모형','https://museumsvictoria.com.au/media/1847/sportsworks-activities-forces-and-physics.pdf#page=12','두꺼운 종이 띠와 종이 고정 핀, 고무줄에 받침대와 각도 눈금을 더했어요.'],
 excretion:['Ingrid Science · 크기로 거르기','https://www.ingridscience.ca/node/769','체로 크기에 따라 거르는 활동을 색 구슬과 꼭지가 달린 깔때기로 구성했어요. 물의 재흡수는 별도 계산으로 나타내요.'],
}
