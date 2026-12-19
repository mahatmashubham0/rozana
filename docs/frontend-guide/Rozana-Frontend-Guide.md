# Rozana • Frontend guide aur test checklist

19 Dec 2026   /   Frontend 6c9b2b5   /   Tiffin

Har topic mein screen ka raasta, button ka naam, example aur expected result milega. Test ID se wohi check Word, PDF ya browser checklist mein dhoondh sakte hain.

**52 topics • 393 checks**   ·   [Rozana kholein](https://rozana-app-159.netlify.app)   ·   [Checklist](Rozana-Checklist.html)   ·   [Word](Rozana-Frontend-Guide.docx)   ·   [PDF](Rozana-Frontend-Guide.pdf)

> Alag test kitchen aur sample accounts use karein. Live customer ke bills, receipts, deliveries ya public listing par experiment na karein. Ye expected results hain. In sabhi tests ko live run nahi kiya gaya hai.

## Jaldi shuru karein

- [P1 · Meals ka poora flow](#p1) — Plan, menu, slot, quantity aur credit mein farq.
- [C2 · Customer ka Meals tab](#c2) — Calendar, history, proof aur complaint.
- [S3 · Skip, leave ya extra dabba](#s3) — S3–S6 mein customer aur vendor ke steps.
- [V5 · Purana customer](#v5) — 30 mein se 15 meals baaki aur ₹1,000 due.
- [X1 · Kaunsi request kahaan aayegi?](#x1) — Customer ka action aur vendor ka inbox.

### Shuruaat aur login

- [A1 · Pehla test kaise karein?](#a1)
- [A2 · Kaunsa page kahaan milega?](#a2)
- [A3 · Registration aur profile setup](#a3)
- [A4 · Login, logout aur device access](#a4)

### Vendor aur CRM

- [V1 · Vendor ka dashboard kaise padhein?](#v1)
- [V2 · Roz ka kaam, alerts aur shortcuts](#v2)
- [V3 · Business profile aur invitation](#v3)
- [V4 · Customer banana aur dhoondhna](#v4)
- [V5 · Purana customer kaise import karein?](#v5)
- [V6 · Customer profile aur history](#v6)
- [V7 · Join request ka sahi decision](#v7)

### Meals, policies aur menu

- [P1 · Meal ka poora flow samjhein](#p1)
- [P2 · Meal time aur skip deadline](#p2)
- [P3 · Vacation aur expiry ke rules](#p3)
- [P4 · Meal plan banana aur manage karna](#p4)
- [P5 · Teen pricing models ka farq](#p5)
- [P6 · Kitne dabbe aur kitne credits?](#p6)
- [P7 · Advance, approval, pause aur code](#p7)
- [P8 · Bache meals aur extra delivery](#p8)
- [P9 · Weekly menu banana](#p9)
- [P10 · Aaj ka special menu aur Revert](#p10)

### Subscriptions aur requests

- [S1 · Customer ko plan dena](#s1)
- [S2 · Schedule aur subscription ka status](#s2)
- [S3 · Ek meal ya kai meals skip karna](#s3)
- [S4 · Vacation ya sirf ek slot ki leave](#s4)
- [S5 · Kal zyada ya kam dabbe chahiye](#s5)
- [S6 · Kitchen ki chhutti](#s6)
- [S7 · Subscription account ka hisaab](#s7)
- [S8 · Expiry, grace aur renewal](#s8)

### Delivery aur routes

- [D1 · Aaj ke delivery stops](#d1)
- [D2 · Deliver, Fail aur galti sudhaarna](#d2)
- [D3 · Customer code aur extra credits](#d3)
- [D4 · Route order aur offline kaam](#d4)

### Billing aur payments

- [B1 · Billing ka khata kaise padhein?](#b1)
- [B2 · Invoice aur automatic billing](#b2)
- [B3 · Receipt, partial payment aur advance](#b3)
- [B4 · UPI aur payment verification](#b4)
- [B5 · Correction, reminders aur PDF](#b5)

### Customer panel

- [C1 · Customer Home aur My vendors](#c1)
- [C2 · Meals tab ka har option](#c2)
- [C3 · Plan request aur badlaav](#c3)
- [C4 · Profile, addresses aur notifications](#c4)
- [C5 · Complaint aur Support conversation](#c5)

### Public marketplace

- [M1 · Public website aur location](#m1)
- [M2 · Kitchen search aur saare filters](#m2)
- [M3 · Store, favourites aur comparison](#m3)
- [M4 · Join vendor ya Subscribe now](#m4)
- [M5 · Apni kitchen public kaise karein?](#m5)
- [M6 · Publish aur public plan requests](#m6)
- [M7 · Help, public links aur privacy](#m7)

### Testing aur review

- [X1 · Kis request ko kahaan dekhein?](#x1)
- [X2 · Testing poori kaise karein?](#x2)

<a id="a1"></a>

## A1 · Pehla test kaise karein?

**Shuruaat → do browsers, do alag logins**

Is guide mein “aaj” ka matlab kitchen ki time zone wali date hai. Har line ek alag check hai. Buttons ke naam English mein rakhe hain taaki screen se seedha match kar sakein.

| Test ID | Option | Kya karein | Kya dikhna chahiye |
|---|---|---|---|
| A1.01 | **Test setup** | Normal browser mein Vendor aur Incognito mein Customer kholein. Alag email aur apne control wale phone use karein. | Dono ek saath login rahenge. Ek ka logout doosre account ko affect nahi karega. |
| A1.02 | **Sample kitchen** | Vendor ko “Asha Tiffins”, area Vesu, city Surat aur time zone Asia/Kolkata dein. Customer ka naam Riya rakhein. | Asha ki private workspace aur Riya ka customer dashboard alag khulenge. |
| A1.03 | **Customer link** | Vendor se Invitations ka code lein. Riya se My vendors mein request bhejein. Vendor se Join requests approve karein. | Riya approved vendor dekh sakegi. Bina approval private meals aur bills nahi dikhenge. |
| A1.04 | **Pehla plan** | Meal plans → New plan mein ₹700 ka 7 din ka Daily Lunch banayein. Cadence Weekly, sabhi din, Lunch × 1, 1 credit, ₹100 rate rakhein. | Automatic credits 7. Pehle test ke liye minimum ₹0, partial approval aur delivery code off rakhein. |
| A1.05 | **Assign** | Subscriptions → Assign subscription mein Riya aur yahi plan chunein. Start aaj, Activate immediately on. Save karein. | Ek active subscription. Riya ko 7 meals aur ₹700 ka charge dikhega. Charge ke liye alag invoice banana zaroori nahi. |
| A1.06 | **Pehli delivery** | Deliveries → Stops mein aaj ka pending Lunch kholkar Deliver, quantity 1, Confirm karein. Customer ka page refresh karein. | 6 credits baaki. Meals calendar mein 1 delivered. Prepaid hone se doosra ₹100 charge nahi lagta. |
| A1.07 | **Pehli receipt** | Billing → Riya → Record payment se ₹200 CASH, sahi date aur unique reference daalein. Isi payment ko dobara report na karein. | Shuru ka balance zero tha to ₹500 due. Meals 6 hi hain. Customer Billing aur vendor ledger dono milne chahiye. |

> **Yaad rakhein**  Training ke liye alag test kitchen rakhein. Live customer par Cancel, Refund, Archive, Publish ya Reverse try karne se asli records badal sakte hain. Is document ke naam aur amounts sirf practice examples hain.

<a id="a2"></a>

## A2 · Kaunsa page kahaan milega?

**Rozana → browser ya mobile**

Website ka base address https://rozana-app-159.netlify.app hai. Neeche diye paths isi address ke baad lagte hain. Vendor ke andar sidebar use karein taaki sahi business selected rahe.

| Test ID | Option | Kya karein | Kya dikhna chahiye |
|---|---|---|---|
| A2.01 | **Public pages** | / par Home, /explore par services, /tiffin par category kholein. /tiffin/surat/vesu jaise area page ko bhi dekhein. | Login se pehle browse kar sakte hain. Valid area mein published kitchen na ho to khaali list ya location prompt milega. |
| A2.02 | **Account pages** | /register, /login, /sessions aur /forgot-password kholein. /reset-password ke liye valid email link chahiye. | Sessions protected hai. Password recovery ka current preview status A4 mein hai. |
| A2.03 | **Vendor entry** | /vendor kholein. Adhoore account ke liye /onboarding/vendor milega. /continue login ke baad sahi agla page chunta hai. | Setup poora hone par business dashboard khulta hai. Galat role se uska data nahi milta. |
| A2.04 | **Customer entry** | /customer, /my-plans aur /account ko linked customer se kholein. Naye customer ki setup screen /onboarding/customer hai. | Pehla Home, doosra Meals aur teesra Profile par le jata hai. Vendor select karne ke baad hi uski details dikhti hain. |
| A2.05 | **Personal lists** | /favourites aur /compare kholein. Store ka real link uske Share button se lein. | Favourites customer login se milti hain. Compare mein isi browser par chune gaye plans aate hain. |
| A2.06 | **Invitation** | /join/ ke aage vendor ka actual code lagta hai. Invitations se link copy karna sabse aasaan hai. | Customer pehle code check karta hai. Link kholne se connection khud approve nahi hota. |
| A2.07 | **Mobile** | Neeche Home, Explore, Favourites, My plans, Account tap karein. Upar location, search aur menu bhi dekhein. | Har tab khulna chahiye. Account menu mein available links login aur role par depend karte hain. |

> **Yaad rakhein**  Latest release ke test mein Sign in, Create account, secure session aur logout chale. Tiffin enabled hai. RO Water aur Milk “Coming soon” hain. Demo data ko live site par expect na karein.

<a id="a3"></a>

## A3 · Registration aur profile setup

**Guest → Sign up / Create account**

Kitchen chalate hain to Vendor chunein. Khana mangwana hai to Customer chunein. Vendor ka CRM record aur customer ka login alag cheezein hain.

| Test ID | Option | Kya karein | Kya dikhna chahiye |
|---|---|---|---|
| A3.01 | **Account type** | Vendor aur Customer tabs ko switch karein. Riya ke liye /register?role=customer kholein. | Customer pehle se select ho sakta hai. Save se pehle sahi tab dobara check karein. |
| A3.02 | **Create account** | Full name, email address aur 12 ya zyada characters ka naya password bharein. Show / Hide se check karein. Create account dabayein. | Session shuru hoga aur setup screen khulegi. Chhota password, invalid email ya pehle se registered email accept nahi hona chahiye. |
| A3.03 | **Business type** | Vendor setup mein Tiffin select rakhein. RO Water aur Milk par click karke dekhein. | Tiffin se hi aage ja sakte hain. Future service ko active business ke roop mein register nahi kar sakte. |
| A3.04 | **Business details** | Business name Asha Tiffins, owner name Asha, phone, street address, optional area Vesu aur city Surat bharein. | Open vendor dashboard par naya workspace aur unique invitation code milega. Bina data dashboard counts zero ho sakte hain. |
| A3.05 | **Tax aur payments** | GST and UPI details section kholein. Trial mein dono blank chhod sakte hain. Agar bharein to apne verified details use karein. | Valid optional values save hon. Invalid format par field sudhaarna padega. UPI save karne se automatic collection shuru nahi hota. |
| A3.06 | **Customer setup** | Full name, phone, delivery address aur city bharein. Open customer dashboard dabayein. | Riya apne profile mein pahunchti hai. Naya account apne aap kisi kitchen ka customer nahi banta. |
| A3.07 | **Adhoora setup** | Setup se Sign out karein, phir wahi email aur password se login karein. | Adhoora setup dobara khulta hai. Doosra business ya duplicate customer banane ki zaroorat nahi. |

> **Yaad rakhein**  Setup form ka phone 8–15 digits ka ho sakta hai, shuru mein + lag sakta hai. Vendor ke CRM form mein Indian 10-digit number ka example diya hai. Duplicate test apne hi test contacts par karein.

<a id="a4"></a>

## A4 · Login, logout aur device access

**Account menu → Sessions / Manage signed-in devices**

Is release mein email-password login test karein. Google aur recovery ke checks ko configuration hone tak Blocked mark kar sakte hain.

| Test ID | Option | Kya karein | Kya dikhna chahiye |
|---|---|---|---|
| A4.01 | **Sign in** | Registered email aur sahi password se login karein. Ek baar galat password bhi try karein. | Sahi login role ya pending setup par le jata hai. Galat password se session nahi banna chahiye. |
| A4.02 | **Protected pages** | Signed-out browser mein /vendor aur /customer kholein. Page ko poora load hone dein. | Login screen par pahunchna chahiye. Dashboard ka private data nahi dikhega. |
| A4.03 | **Session refresh** | Login ke baad protected page reload karein. Valid session ke saath dobara site kholein. | Login bana rehta hai. Short session expire hone par /renew valid refresh session se access la sakta hai. Revoked session mein login dobara chahiye. |
| A4.04 | **Active sessions** | Wahi test login do browsers mein karein. Sessions mein This device, Other session, browser aur last sign-in / refresh dekhein. | Alag devices ki entries samajh aani chahiye. Back to workspace se wapas ja sakte hain. |
| A4.05 | **Revoke** | Pehle browser se doosre session par Revoke dabayein. Doosre browser mein protected page dobara kholein. | Doosre session ka access band. Current browser mein kaam jaari rahega. |
| A4.06 | **Sign out** | Account menu → Sign out karein. Back aur refresh se purana dashboard kholne ki koshish karein. | Protected data dobara nahi khulega. Logout ke liye current device par Sign out use karein. |
| A4.07 | **Continue with Google** | Preview mein grey button aur unavailable message check karein. Enabled setup mein registration par role chun kar Google consent dein. | Abhi disabled hona expected hai. Configured login mein verified Google account se linked identity hi khulti hai. |
| A4.08 | **Forgot / reset password** | Abhi /forgot-password par unavailable aur Back to sign in dekhein. Mail on hone par email submit, inbox link, new password aur confirm password use karein. | Preview mein reset mail nahi jata. Enabled system mein link 30 minute, ek baar ke liye hai. Reset ke baad naya password use karein. |

> **Yaad rakhein**  Bahut baar galat login karne par thodi der rukna pad sakta hai. Password, delivery code, bank details aur reset link checklist ke notes mein na daalein.

<a id="v1"></a>

## V1 · Vendor ka dashboard kaise padhein?

**Vendor → Overview**

Har figure ka matlab alag hai. Test se pehle starting numbers note kar lein. Agar purane customers hain to poore total ki jagah badlav dekhein.

| Test ID | Option | Kya karein | Kya dikhna chahiye |
|---|---|---|---|
| V1.01 | **Total customers** | Teen alag profiles ko Active, Inactive aur On vacation rakhein. Ek aur profile archive karein. | Pehle teen total mein count honge. Archived aur pending join request count mein nahi aayenge. |
| V1.02 | **Today’s deliveries** | Ek customer ko Lunch aur Dinner, doosre ko Lunch dein. Teeno pending hon. Pehla Lunch deliver karein. | 3 scheduled, 1 completed, 2 pending. Failed stop overview mein baaki ka hissa ho sakta hai. Skip, leave aur cancel alag hain. |
| V1.03 | **Meal preparation** | Riya ka Lunch qty 2 aur Meera ka qty 1 rakhein. Breakfast aur Dinner bhi alag se dekhein. | Lunch 3 portions dikhenge, bhale hi sirf 2 stops hon. Skipped today aur On leave today alag counts hain. |
| V1.04 | **Total revenue** | ₹700 prepaid plan ek baar assign karein. Iske liye baad mein invoice banayein. | Posted charge ₹700 hai. Invoice banane se revenue ₹1,400 nahi hona chahiye. Discount revenue ko ghata sakta hai. |
| V1.05 | **Payments received** | ₹200 ki live receipt save karein. Opening import mein ₹2,000 ki historical payment bhi ho. | All-time gross receipts mein nayi ₹200 entry judti hai. Purane ₹2,000 dobara collection mein nahi judte. |
| V1.06 | **Outstanding balance** | Riya par ₹500 dues aur Meera ka ₹100 advance rakhein. | Pending collection ₹500 hai. Meera ka advance Riya ki dues ko kam nahi karta. |
| V1.07 | **Revenue overview** | Last 7, 30, 90 days aur Custom dates → From / To → Apply badlein. Daily amounts bhi kholein. | Chart mein date ke hisaab se Revenue aur Payments compare honge. Upar ke all-time cards is filter se nahi badlenge. |

> **Yaad rakhein**  Empty chart ka matlab us date range mein activity nahi hai. Pehle customer, phir subscription aur phir payment banakar har metric ka antar dekhein.

<a id="v2"></a>

## V2 · Roz ka kaam, alerts aur shortcuts

**Vendor → Overview, Notifications aur account menu**

Subah pehle sahi kitchen ka naam dekhein. Doosri tab mein changes hue hon to Refresh workspace se naya data lein.

| Test ID | Option | Kya karein | Kya dikhna chahiye |
|---|---|---|---|
| V2.01 | **Subscription overview** | Active, Paused, Expiring soon, Expired aur Manage all dekhein. Ek subscription ko reminder window ke andar rakhein. | Upcoming renewals mein customer, plan aur expiry milegi. Expiring ka matlab abhi chal rahi service bhi ho sakti hai. |
| V2.02 | **Subscription credits** | Ek hi product ke do approved prepaid plans kholein. Sold, Consumed, Remaining, Reserved, Overdraft, Expired aur Carried compare karein. | Product ke hisaab se units aur active / renewed count milenge. Reserved abhi deliver nahi hua hai. |
| V2.03 | **Sync schedules & expiry** | Din ki shuruaat mein button dabayein. Nayi dates, eligible expiry aur renewals check karein. | Schedule aur due status refresh honge. Ye on-demand action hai. Background mein roz apne aap chalne ki assumption na rakhein. |
| V2.04 | **Needs attention** | Ek join, ek leave aur ek quantity request pending rakhein. Koi ek resolve karke refresh karein. | Pending count us hisaab se badlega. Expiring subscriptions alag dikhengi. Marketplace aur Support ke inbox bhi alag dekhein. |
| V2.05 | **Recent activity** | Profile edit, customer add ya delivery confirm ke baad Overview par lautein. | Recent activity mein naye events upar dikhenge. Ye poori history ki jagah chhoti list hai. |
| V2.06 | **Quick actions** | Subscriptions, Meal plans, Daily menus, Meal requests, Customers aur Meal policies shortcuts kholein. | Har shortcut sahi section mein le jata hai. Daily menus se Menus khulta hai. |
| V2.07 | **Notifications** | Bell se unread list dekhein. Mark all read karein. Join requests phir kholein. | Unread badge kam hoga. Kisi ki request approve ya reject nahi hogi. |
| V2.08 | **Navigation** | Desktop sidebar collapse / expand, mobile menu open / close, Escape, Refresh workspace aur avatar menu try karein. | Business profile, Manage sessions aur Sign out milenge. Ek se zyada business ka access hai to Switch business bhi dikhega. |

> **Yaad rakhein**  Owner aur Manager ke options alag ho sakte hain. Customer dashboard ka shortcut tabhi dikhega jab usi login ka customer profile bhi ready ho.

<a id="v3"></a>

## V3 · Business profile aur invitation

**Vendor → Business profile / Invitations**

Owner account se details edit karein. Manager ko profile ke fields read-only mil sakte hain. Marketplace ka public naam aur photo alag publish hote hain.

| Test ID | Option | Kya karein | Kya dikhna chahiye |
|---|---|---|---|
| V3.01 | **Business logo** | Upload logo se 2 MB tak ka PNG, JPEG ya WebP chunein. Save profile karke refresh karein. | Saved logo dikhega. Badi ya galat file par error aana chahiye. Remove logo ke baad Save profile bhi karein. |
| V3.02 | **Business details** | Business name, Owner name, Contact email aur Phone number badlein. Save profile dabayein. | Business ki details update hongi. Contact email badalne se login email badal gaya aisa na maanein. |
| V3.03 | **Business address** | Street address, optional Area aur City set karein. Example mein Vesu aur Surat lein. | Refresh ke baad naya address dikhe. Public delivery area ke liye Marketplace mein coverage alag set karni hai. |
| V3.04 | **Tax and payment details** | GST number, UPI ID aur Business notes ko check karein. GST ke liye 15 uppercase letters / digits wale apne valid details dein. | Galat input par validation milega. UPI customer ko payment ke liye dikh sakta hai. GST number se automatic tax calculation nahi hota. |
| V3.05 | **Vendor code** | Invitations ya Share invitation kholein. Code copy karein aur case, spaces check karein. | Kitchen ka unique code milta hai. Refresh par bhi wahi code rehta hai. Auto-copy na ho to text manually copy karein. |
| V3.06 | **Invitation link** | Link copy karke guest browser mein kholein. Create customer account ya Continue with existing account chunein. | Login / setup ke baad code review karke connection request bhej sakte hain. Link baar-baar use ho sakta hai. |
| V3.07 | **Download QR code** | QR save karein. Customer ke My vendors mein Scan vendor QR from photo se file select karein. | Code padhne ke baad customer verify karke submit kare. Blurry QR fail ho to code type karein. |

> **Yaad rakhein**  Code, link aur QR teenon ka result ek pending connection hai. Is approval se plan assign nahi hota. Pehla plan dene ke liye S1 dekhein.

<a id="v4"></a>

## V4 · Customer banana aur dhoondhna

**Vendor → Customers → Add customer → New customer**

Bina customer login ke bhi vendor private CRM record bana sakta hai. Is record se kitchen ko order, delivery aur balance manage karne mein madad milti hai.

| Test ID | Option | Kya karein | Kya dikhna chahiye |
|---|---|---|---|
| V4.01 | **New customer** | Full name aur phone bharein. Email, address, area aur notes jahan available hon wahan daalein. Save customer karein. | Nayi profile khulegi. Login invite nahi gaya hai to No connected account dikh sakta hai. |
| V4.02 | **Rate aur quantity** | Rate per meal ₹90, Default quantity 2 aur notes “gate par dena” rakhein. | Profile aur list mein defaults save honge. Assign karte waqt final Qty, Rate aur agreed price alag se verify karein. |
| V4.03 | **Status** | Edit customer se Active, Inactive aur On vacation ek-ek baar save karein. | List aur dashboard count update honge. Date wali leave ke liye Schedule leave chahiye. Sirf status se expiry extension assume na karein. |
| V4.04 | **Search** | Naam ka hissa, phone aur email se Riya dhoondhein. Address / area ka word bhi try karein. | Matching customers hi rahenge. Doosre vendor ki Riya yahan nahi dikhegi. |
| V4.05 | **Filters** | Status cards aur dropdown mein All customers, Active, Inactive, On vacation aur Archived try karein. Area Vesu lagayein. | Status aur area saath lagte hain. Exact area ka spelling check karein. Clear filters se normal list wapas aaye. |
| V4.06 | **Sort** | Newest first, Oldest first, Name A–Z aur Name Z–A badlein. | Order badlega. Customer record ya balance nahi badalta. |
| V4.07 | **Rows aur pages** | Rows per page 5, 10, 20 ya 50 chunein. 6 customers ke saath 5 chunein aur Next / Previous chalayein. | Page 1 par 5 aur page 2 par 1 result milega. Filter badalne par pehli page check karein. |
| V4.08 | **Duplicate test** | Usi kitchen mein wahi phone ya email dobara save karein. Indian number ke saath aur bina +91 bhi test karein. | Duplicate reject hona chahiye. Archived matching record ko pehle Restore karein. |

> **Yaad rakhein**  CRM ka customer aur registered user alag ho sakte hain. Riya baad mein register kare to V7 mein Link and approve se purani history saath rakhein.

<a id="v5"></a>

## V5 · Purana customer kaise import karein?

**Customers → Add customer → Existing customer**

Example mein Riya ne 30 meals ₹3,000 mein liye. Woh 15 kha chuki hai aur ₹2,000 de chuki hai. Import se pehle uski notebook ya receipt se numbers mila lein.

| Test ID | Option | Kya karein | Kya dikhna chahiye |
|---|---|---|---|
| V5.01 | **Original dates** | Original joining date aaj se 20 din pehle, Subscription start 15 din pehle aur Expiry date 14 din baad rakhein. | Pehli joining, plan start aur original end alag save hon. History mein aaj ka naya plan start nahi dikhna chahiye. |
| V5.02 | **Plan aur usage** | Total plan amount ₹3,000, Total meals 30, Consumed meals 15 daalein. | Opening summary mein Remaining meals 15. Consumed 31 try karein to invalid hona chahiye. Remaining system nikalta hai. |
| V5.03 | **Previous payments** | ₹1,200 aur ₹800 ki do entries Add payment se daalein. Paid on aur Reference pata ho to daalein. Galat row Remove payment se hatayein. | Payments ka total ₹2,000. Do entries ke saath phir ₹2,000 ki teesri row na jodein. Total ek hi row mein bhi de sakte hain. |
| V5.04 | **Payment dates** | Purani receipt ke liye joining ke baad aur import ke din se pehle ki date lein. Pata nahi ho to date blank chhodein. | History mein receipt bachegi. Aaj ki nayi live payment baad mein alag record karein. |
| V5.05 | **Earlier balance** | Sirf plan se pehle ka alag bakaya ho to +₹300 daalein. Usi box mein purane credit ke liye −₹300 test karein. | Pehle example mein ₹1,300 due. Doosre mein ₹700 due. ₹1,000 pending ko yahan dobara mat daalein. |
| V5.06 | **Additional advance** | Earlier balance zero karein. Listed payments ke alawa ₹200 advance daalein. Phir ₹1,200 se test karein. | ₹200 advance par ₹800 pending. ₹1,200 advance par ₹200 Advance credit. Net zero par Settled. |
| V5.07 | **Import customer** | Example ke liye extra advance aur earlier balance wapas zero karke summary confirm karein. Import customer ek baar dabayein. | Opening balance ₹1,000 due, 15 meals baaki. Previous payments history mein hain. Nayi ₹3,000 receipt ya charge nahi banna chahiye. |

> **Yaad rakhein**  Formula yaad rakhein. Purana alag bakaya + plan amount − listed payments − alag advance = opening balance. Positive matlab customer ko dena hai. Negative matlab uska credit hai.

<a id="v6"></a>

## V6 · Customer profile aur history

**Customers → customer ka naam**

Imported plan mein pehle khaaye gaye meals ka total hota hai. Woh 15 alag purani deliveries ka fake calendar nahi banata.

| Test ID | Option | Kya karein | Kya dikhna chahiye |
|---|---|---|---|
| V6.01 | **Profile summary** | Naam, phone, email, address, area, notes, joined date, status, rate, default qty aur connection dekhein. | Kis customer ka record aur kaunsa login connected hai, dono clear hone chahiye. |
| V6.02 | **Edit customer** | Ek nayi street ya delivery note save karein. Cancel ya Back to customer se unsaved edit chhodkar bhi dekhein. | Saved details hi badlein. Purana agreed price, historical payments aur original meal usage safe rahen. |
| V6.03 | **Opening plan** | V5 wale record mein Opening balance, Opening plan, Usage at import aur Earlier balance dekhein. | Original 30, imported consumed 15, remaining 15 aur ₹1,000 due match karein. Opening summary history hai. |
| V6.04 | **Imported schedule** | Subscriptions mein Imported opening plan kholein. Agar slots nahi hain to Edit schedule se Lunch aur weekdays set karein. | Eligible future dates ke stops dikh sakte hain. Purana period bill nahi hoga. Isi plan ki duplicate fresh assignment na karein. |
| V6.05 | **Subscription history** | Customer ki Subscriptions list, imported / custom labels aur dates dekhein. Naye term ke liye Assign plan shortcut check karein. | Sahi customer preselected rahe. Ek hi date aur slot par duplicate service se bachenge. |
| V6.06 | **Payment aur delivery history** | Payments mein Previous payment, imported advance, live receipt, refund dekhein. Deliveries mein date, quantity aur result check karein. Pages badlein. | ₹2,000 purana payment live revenue mein nahi judega. Agli 1-credit delivery ke baad 15 se 14 meals baaki hone chahiye. |
| V6.07 | **Archive customer** | Sirf test record par Archive customer → Confirm archive karein. Pehle Cancel bhi test karein. | Record active list se hata aur login link disconnect hua. Opening, history aur outstanding ab bhi bache hain. |
| V6.08 | **Restore customer** | Archived filter mein record kholein. Restore customer → Confirm restore karein. | Wahi profile wapas. Login access ke liye nayi connection request approve karein. Dobara import na karein. |

> **Yaad rakhein**  Import ke baad ₹1,000 ki asli payment ek baar record karne par net due zero hoga, agar aur koi entry nahi hui. Opening balance ka historical figure tab bhi ₹1,000 rahega.

<a id="v7"></a>

## V7 · Join request ka sahi decision

**Customer → My vendors • Vendor → Join requests**

Approval se pehle naam, phone aur email customer se mila lein. “Matching profile” ek suggestion hai. Sahi profile se link karne par payment history bhi us login ko milti hai.

| Test ID | Option | Kya karein | Kya dikhna chahiye |
|---|---|---|---|
| V7.01 | **Code request** | Customer ke My vendors / Add a vendor mein code bharein. Request connection dabayein. | Customer ko pending status, vendor ko join request aur alert mile. Jab tak approved nahi hai, private data nahi khulega. |
| V7.02 | **Link and approve** | CRM mein matching offline customer pehle se rakhein. Request kholkar matching profile verify karein. Link and approve → Confirm approval. | Wahi CRM record registered login se linked. Total customers count dobara nahi badhega. Purani dues aur meals milenge. |
| V7.03 | **Add and approve** | Aisa naya test customer request kare jiska match nahi hai. Add and approve select karein. | Ek fresh customer profile aur approved connection banega. Koi subscription automatic nahi lagega. |
| V7.04 | **Conflict** | Test mein phone ek record aur email kisi aur se match ho. Match pehle se linked ho ya Archived ho tab bhi dekhein. | Approval block hona chahiye. Pehle sahi details resolve ya profile restore karein. Naya duplicate record banakar avoid na karein. |
| V7.05 | **Reject / Cancel** | Wrong request par Reject → Confirm rejection karein. Kisi doosri confirmation par Cancel dabayein. | Rejected customer dobara apply kar sakta hai. Cancel se pending decision nahi badlega. |
| V7.06 | **Multiple vendors** | Riya ka doosra code approve karayein. Customer mein Switch vendor se Asha aur doosri kitchen ke beech jayein. | Ek login se do alag histories. Asha ki dues, address changes, meals aur messages doosri kitchen ke records mein nahi judte. |
| V7.07 | **Kahaan approve karein?** | Sirf connection ho to Join requests. Marketplace plan bhi manga ho to link approval ke baad Marketplace → Subscription requests dekhein. | Do decisions alag hain. Connection approved hone par bhi plan request pending reh sakti hai. |

> **Yaad rakhein**  Agar matching profile mein doosre vyakti ki history dikhe to approval na dein. Request ko pending rakhein, record verify karein, phir decision lein.

<a id="p1"></a>

## P1 · Meal ka poora flow samjhein

**Vendor → Meal policies, Meal plans, Menus, Subscriptions, Deliveries**

Riya ko roz dabba bhejne ke liye ye alag decisions hain. Khaane mein kya jayega, kitne dabbe jayenge, kitna bill hoga aur kab credit katega, sab alag jagah set hote hain.

| Test ID | Option | Kya karein | Kya dikhna chahiye |
|---|---|---|---|
| P1.01 | **Product** | Meal plans → New plan mein “Regular Tiffin” product banayein. | Product service ka naam hai. Iske ek hi prepaid account mein Lunch aur Dinner rakhe ja sakte hain. |
| P1.02 | **Slot** | Meal policies → Meal slot delivery times mein Breakfast 08:00, Lunch 12:30 aur Dinner 19:30 set karein. | Slot batata hai kis time ka khana hai. Ek din mein teen alag stops ban sakte hain. |
| P1.03 | **Menu** | Menus mein Monday Lunch ke liye Dal, Rice aur Roti add karein. | Customer ko dishes dikhengi. Sirf menu save karne se koi subscription, delivery ya bill nahi banta. |
| P1.04 | **Plan** | Meal plans mein “Lunch + Dinner 30 days” banayein. Dono slots mein qty 1, credits 1 aur rate ₹55 rakhein. Price ₹3,300. | 30 din sabhi weekdays par 2 slots se 60 credits. Ye reusable offer hai. |
| P1.05 | **Subscription** | Riya ko aaj se yahi template Assign karein. Customer, weekdays, price aur expiry check karein. | Riya ka apna contract aur eligible schedule banega. Approval required ho to pehle uski condition poori karein. |
| P1.06 | **Occurrence / stop** | Deliveries → Stops mein aaj ka Lunch aur Dinner dekhein. Lunch ko Deliver karein. | Ek line ka matlab ek date ka ek scheduled slot hai. Lunch complete, Dinner pending, 59 credits baaki. |
| P1.07 | **Payment** | Riya ₹1,500 deti hai. Uski subscription ke against receipt ek baar verify karein. | Due ₹1,800. Payment se ₹ amount badalta hai. Delivery se meals used badalte hain. |

> **Yaad rakhein**  P1 ka ₹3,300 example aur A1 ka ₹700 example alag tests hain. Ek hi customer par same Lunch dates overlap karengi. Doosre test ke liye alag customer ya alag date range lein.

<a id="p2"></a>

## P2 · Meal time aur skip deadline

**Vendor → Meal policies → Workspace preferences / Meal skip cutoffs**

Pehle time zone aur slot time sahi karein. Delivery ka time aur use skip karne ki last time alag hain. Settings aur slot timings ke alag Save buttons hain.

| Test ID | Option | Kya karein | Kya dikhna chahiye |
|---|---|---|---|
| P2.01 | **Business time zone** | Asia/Kolkata daal kar Save settings karein. Delivery date aur cutoff customer screen par compare karein. | Kitchen ki local date aur clock use honge. Customer ke phone ki time zone se rule change nahi hota. |
| P2.02 | **Expiry reminder window** | 7 set karein. Aaj se 5 din baad aur 10 din baad khatam hone wale do active plans lein. | 5 din wala Expiring soon mein aayega. Range 1–90 din hai. Reminder se plan apne aap renew nahi hota. |
| P2.03 | **Meal slot delivery times** | Breakfast, Lunch, Dinner ke start times change karein. Save slot times dabayein. Refresh ke baad dubara dekhein. | Chosen timings save rahengi. Nayi assignment mein slot names aur time verify karein. |
| P2.04 | **No meal skips** | Skip policy mein No meal skips chunein. Customer ko active plan par Skip meal try karayein. | Self-service skip allowed nahi hai. Per-skipped-meal extension bhi saath active nahi rehni chahiye. |
| P2.05 | **Before each meal** | Minutes before meal = 60 rakhein. Lunch 12:30 aur Dinner 19:30 ho. Slot overrides blank rakhein. | Lunch ki deadline 11:30, Dinner ki 18:30. 11:31 par Lunch ka normal skip reject hona chahiye. Input 0–10,080 minute hai. |
| P2.06 | **Fixed local time** | Default cutoff 08:00, Days before delivery 0 rakhein. Phir 1 karke kal ka Lunch check karein. | 0 ka matlab usi din 08:00. 1 par ek din pehle 08:00. 0–7 din pehle tak choose kar sakte hain. |
| P2.07 | **Slot override** | Default 08:00 aur Dinner 15:00 daalein. Breakfast aur Lunch blank chhodein. Save settings karein. | Dinner 15:00 tak aur baaki 08:00 tak. Fixed time mein Days before bhi lagega. Before each meal mode mein override delivery wale din ka hai. |

> **Yaad rakhein**  Cutoff test ke liye aaj ka aisa slot lein jo abhi deliver nahi hua. Test kitchen mein deadline pehle abhi se 5 minute aage, phir alag slot par 5 minute peeche set karke dono results compare karein.

<a id="p3"></a>

## P3 · Vacation aur expiry ke rules

**Vendor → Meal policies → Leave and extensions**

Skip ek ya kai selected meals ke liye hai. Leave ek date range ki chhutti hai. Pause poori subscription ko rokta hai. In teenon ke rules alag check karein.

| Test ID | Option | Kya karein | Kya dikhna chahiye |
|---|---|---|---|
| P3.01 | **No leave** | Leave policy mein No leave select karein. Customer se Request vacation try karayein. | Nayi leave submit nahi honi chahiye. Skip ka decision uski apni setting karegi. |
| P3.02 | **Approval required** | Kal se do din ki leave maangein. Notice condition pehle poori karein. Vendor se Meal requests kholein. | Pehle Pending. Approve ke baad hi affected slots On leave honge. Reject par purana schedule rahega. |
| P3.03 | **Automatic approval** | Alag dates par Automatic approval laga kar valid request submit karein. | Nateeja Approved milega. Vendor ko alag approval click nahi karna hai. |
| P3.04 | **Minimum notice** | 24 hours rakhein. Ek request bahut late aur doosri teen din aage ke liye karein. | Kam notice wali request reject hogi. Blank ka matlab minimum nahi. Field mein 0–720 ghante tak de sakte hain. |
| P3.05 | **Maximum leave** | Maximum leave 3 days rakhein. Som se Guru aur phir Som se Budh tak test karein. | 4 din reject, 3 din baaki rules poore karne par allowed. Blank par limit nahi. Input 1–365 din. |
| P3.06 | **No extension** | Subscription extension → No extension chunein. Eligible meal skip karein. | Meal consume nahi hota, lekin expiry ki date nahi badhti. Unused meals ko expiry par kya hoga, ye plan ke rules mein hai. |
| P3.07 | **One day per leave day** | Do aise din approve karein jinmein Lunch aur Dinner dono scheduled hain. Limit available rakhein. | 4 affected slots par 2 din ka extension. Jis din delivery hi nahi hai, use extra din mat ginein. |
| P3.08 | **One day per skipped meal** | Ek din Lunch aur Dinner dono skip karein. Limit kam se kam 2 honi chahiye. | 2 eligible skipped slots par +2 din. Iske liye skip policy enabled honi chahiye. |
| P3.09 | **Extension limit** | Limit 2 days rakhein. 3 eligible skips ka test karein. Save settings ke baad Effective expiry padhein. | Is limit ke andar extension 2 din tak. Blank par explicit cap nahi. Zero dene par extra din nahi milenge. |

> **Yaad rakhein**  Ek samay mein subscription extension ka ek option select hota hai. Plan ka “Extend expiry by paused days” aur kitchen holiday ka checkbox alag hain. Vacation status set karna dated leave approve karne ke barabar nahi hai.

<a id="p4"></a>

## P4 · Meal plan banana aur manage karna

**Vendor → Meal plans → New plan / Create first plan**

Plan ko rate card samjhein. Ek baar sahi offer bana lein, phir alag customers ko dates aur schedule ke saath assign karein. Plan save karna public listing se alag hai.

| Test ID | Option | Kya karein | Kya dikhna chahiye |
|---|---|---|---|
| P4.01 | **Product** | Product list se Regular Tiffin chunein. Naya product chahiye to Product name → Add product karein. | Naya product select kar sakte hain. Ek prepaid account mein ek product hi rakhein. Alag product ke liye alag subscription lein. |
| P4.02 | **Category aur naam** | Tiffin rakhein. Plan name “Office Lunch 5 Days” aur description mein packing ya instructions daalein. | Naam list mein milega. RO Water aur Milk locked dikhte hain. Customer-facing listing ka product name baad mein set kar sakte hain. |
| P4.03 | **Plan cadence** | Naye form mein Daily, Weekly, Monthly aur Custom validity badlein. | Pehle teen options 1, 7 aur 30 din ki shuruaati values dete hain. Custom mein jaise 10 din apne hisaab se daalein. Final fields check karein. |
| P4.04 | **Meal preference** | Vegetarian, Non-Vegetarian aur Custom preference ek-ek baar select karein. Custom label “Jain” daalein. | Chosen preference plan ke saath rahegi. Custom select karke bina label save karne par error aana chahiye. |
| P4.05 | **Delivery weekdays** | Mon, Tue, Wed, Thu, Fri rakhein. Sat aur Sun hata dein. Phir sabhi 7 din test karein. | Weekdays delivery ko control karte hain. Kam se kam ek din rahega. Billing frequency badalne se weekdays nahi badalne chahiye. |
| P4.06 | **Create plan / Cancel** | Price, slots aur credits P5–P7 se set karein. Cancel se draft chhodein, phir Create plan karein. | Cancel se naya plan nahi banna chahiye. Saved plan Active list mein details aur Assign ke saath milega. |
| P4.07 | **Search aur filter** | Search plans mein Office likhein. Active, Archived, All aur All cadences / Daily / Weekly / Monthly / Custom try karein. | List chhoti hogi. Plan price, validity, schedule, billing aur active subscribers dekh sakte hain. Multiple pages hon to badlein. |
| P4.08 | **Edit / Archive / Restore** | Edit se price ₹500 → ₹550 karein. Save plan changes. Archive karein, phir Archived se Restore karein. | Nayi assignment naya price use kar sakti hai. Pehle se assigned contract ka price locked rehta hai. Public plan ko dobara approve karna pad sakta hai. |

> **Yaad rakhein**  Test ke liye ek ₹500 ka Mon–Fri Lunch, ek ₹3,300 ka daily Lunch + Dinner aur ek pay-per-delivery plan rakhein. In teenon par billing ka farq aasani se dikhega.

<a id="p5"></a>

## P5 · Teen pricing models ka farq

**Meal plans → Pricing model, Billing frequency aur Validity**

Cadence plan ki type hai. Billing frequency batati hai price kis cycle ka hai. Delivery days batate hain dabba kab jayega. Invoice banane ki Automatic setting Billing mein hai.

| Test ID | Option | Kya karein | Kya dikhna chahiye |
|---|---|---|---|
| P5.01 | **Prepaid quantity** | ₹3,000, 30 meal credits aur Lunch × 1 wala plan assign karein. Payment abhi zero rakhein. Approval condition off ho. | Purchase charge ₹3,000 ek baar. Har normal delivered Lunch se 1 credit kam. Customer ne kitna pay kiya woh alag balance hai. |
| P5.02 | **Fixed-price period** | ₹600 ka Weekly fixed plan banayein. Mon–Fri lunch rakhein. Eligible week poora hone ke baad invoice issue karein. | Contract cycle ka ₹600 lagta hai. Sirf 4 actual deliveries hone se price apne aap ₹480 nahi banta. Alag concession chahiye to Adjust dekhein. |
| P5.03 | **Pay per delivery** | Lunch rate ₹90 rakhein. Ek din quantity 2 deliver karein. Agle scheduled din Fail test karein. | Pehle din actual 2 × ₹90 = ₹180. Failed delivery ke liye successful handover wala charge nahi banna chahiye. |
| P5.04 | **Billing frequency** | Daily, Weekly, Monthly, One-time / Prepaid cycle dekhein. ₹3,000 prepaid package ke liye One-time chunein. | Billing cycle alag save hoti hai. Weekly billing rakhkar bhi roz service de sakte hain. Prepaid charge receipt par baar-baar nahi lagta. |
| P5.05 | **Plan price aur slot rate** | Plan price ₹700 aur Lunch rate ₹100 compare karein. Pay per delivery mein Default rate / cycle price aur slot ka Rate dono check karein. | Contract ka price aur individual slot rate alag fields hain. Pay-per-delivery mein assigned slot ka rate zaroor verify karein. |
| P5.06 | **Validity (days)** | Monday start par 7 din test karein. Fixed / prepaid mein end ya validity zaroor rakhein. Pay per delivery ke liye ongoing test karein. | 7 din ka term Sunday tak inclusive hai. Ongoing plan mein end blank ho sakta hai. Bina expiry ke Extend expiry ka target nahi hai. |

> **Yaad rakhein**  Example alag customers par chalayein. ₹700 ka prepaid plan assign karna, ₹700 ki invoice banana aur ₹700 receive karna teen actions hain. Inse ₹2,100 ka revenue nahi banna chahiye.

<a id="p6"></a>

## P6 · Kitne dabbe aur kitne credits?

**Meal plans → Meal slots included → automatic ya fixed credits**

Qty / meal kitchen ko batata hai kitne dabbe banane hain. Credits / delivery batata hai us slot ki poori planned delivery par kitne credits use honge. Rate (₹) ek unit ke liye hai.

| Test ID | Option | Kya karein | Kya dikhna chahiye |
|---|---|---|---|
| P6.01 | **Single slot** | Sirf Breakfast, sirf Lunch ya sirf Dinner on karke 3 alag templates try karein. Qty 1 rakhein. | Sirf selected slot ki dates banti hain. Sabhi slots off karne par plan save nahi hoga. |
| P6.02 | **Combined slots** | Breakfast + Lunch, Lunch + Dinner, Breakfast + Dinner ya teenon chunein. Har slot ka qty aur rate alag dein. | 7 din teenon slots × 1 hon to 21 scheduled meals. Sirf Lunch + Dinner hon to 14. |
| P6.03 | **Qty / meal** | Lunch qty 2, Dinner qty 1, dono daily aur credits blank. 7 din ki validity rakhein. | Roz 3 portions. Hafte mein 14 Lunch + 7 Dinner = 21 portions. Credits blank hon to quantity use hoti hai. |
| P6.04 | **Credits / delivery** | Lunch ke 2 dabbay ek family pack hain. Qty 2, Credits / delivery 1 dekar poori quantity confirm karein. | Preparation mein 2 portions. Poore pack ki delivery par 1 credit use hoga. Tiffin ke liye whole numbers rakhein. |
| P6.05 | **Calculate credits** | Calculate credits from delivery days and quantities on karein. 7 din mein Mon–Fri, Lunch 1 aur Dinner 1 rakhein. | 5 eligible din × 2 = 10 credits. Sirf calendar ke 7 din ko 14 meals na maanein. |
| P6.06 | **Estimated credits · auto** | Validity 3 din, Mon–Fri schedule. Friday se nayi subscription assign karein. Final total kholkar check karein. | Template ka Monday-start estimate 3 ho sakta hai. Actual Fri–Sun mein sirf Friday aata hai, isliye 1 eligible Lunch. |
| P6.07 | **Fixed allowance** | Auto checkbox off karke Included meal credits 20 aur validity 30 daalein. | Total 20 hi rahega. 30 dates ka matlab 30 free meals nahi. Extra usage ke liye P8 ke rules check karein. |

> **Yaad rakhein**  Formula har slot ke liye alag lagayein. Us slot ke eligible din × uske credits. Phir sab slots jodein. Qty 2 aur credits 1 diye hon to 2 ko dobara multiply na karein.

<a id="p7"></a>

## P7 · Advance, approval, pause aur code

**Meal plans → Prepaid quantity → Credits & payment rules**

Naya plan save karke nayi subscription par test karein. Existing contract ne apne purchase ke time ke rules save kiye hain. Plan template edit karne se pehle wale customer ke terms nahi badalte.

| Test ID | Option | Kya karein | Kya dikhna chahiye |
|---|---|---|---|
| P7.01 | **Minimum advance** | ₹3,300 plan par ₹1,500 minimum rakhein. Pehle ₹1,000 ki payment verify karein. | ₹500 aur dena baaki hai, isliye credits unlock nahi hone chahiye. Minimum plan price se bada daalne par reject hoga. |
| P7.02 | **Require approval for partial payments** | Is switch ko on rakhein. Aur ₹500 verify karke minimum poora karein. Subscription account mein Approve subscription dabayein. | Minimum aur vendor approval poore hone par saare 60 credits milte hain. ₹1,800 due hai. Sirf 1,500/3,300 ke hisaab se thode credits nahi milte. |
| P7.03 | **Full payment** | Doosre test mein poori ₹3,300 verified receipt link karein aur account refresh karein. | Payment ki approval condition poori ho jati hai. Future start date wali subscription ko aaj ki delivery nahi milti. |
| P7.04 | **Bina minimum** | Minimum 0 aur approval off rakhein. Eligible prepaid plan assign karein. | Normal vendor assignment par grant mil sakta hai, chahe price abhi due ho. Due aur credits alag se dekhein. |
| P7.05 | **Require customer code** | Code on karke linked Riya ko aaj ka due slot khulwayein. Vendor ko customer code maangna chahiye. | Valid code ke bina delivery confirm nahi honi chahiye. Code customer ki Delivery tab mein hai. Ye phone par bheja hua SMS nahi hai. |
| P7.06 | **Customers can pause and resume** | Ek plan mein on aur ek mein off rakhein. Approved active subscription ka customer view dekhein. | On par Pause subscription, paused hone par Resume subscription. Off par vendor se contact karna padega. |
| P7.07 | **Extend expiry by paused days** | Option on rakhein. Eligible 2 din ka pause complete hone par Resume karein. Available extension limit bhi check karein. | Allowed pause days expiry ko badha sakte hain. Off ho to sirf pause se term aage nahi jayega. Same-day pause aur resume se 2 din nahi milenge. |

> **Yaad rakhein**  Pending payment report ko verified amount mein na ginein. General receipt se bhi prepaid approval apne aap nahi milta. Sahi subscription choose karke receipt link karna zaroori hai.

<a id="p8"></a>

## P8 · Bache meals aur extra delivery

**Meal plans → Credits & payment rules → Expiry & renewal / Extra deliveries**

60 meals ka plan ₹3,300 ka hai. 56 credits used hain. 4 unused credits bache hain. Har rule alag plan par test karein. Same 4 credits ka cash adjustment aur carry dono ek saath nahi milte.

| Test ID | Option | Kya karein | Kya dikhna chahiye |
|---|---|---|---|
| P8.01 | **Deduct value from next bill** | Same product ka next plan ₹3,300 ka lein. Eligible renewal par 4 × ₹55 calculate karein. | ₹220 adjustment se naya payable ₹3,080 ho sakta hai. Chhoot naye plan ki price se zyada nahi hoti. Bank mein refund nahi aata. |
| P8.02 | **Expire unused meals** | Unused meals → Expire unused meals. Grace khatam hone dein aur account sync karein. | Purane 4 lapse. Naya 60-meal plan 60 se shuru hoga. Carry ya cash discount zero. |
| P8.03 | **Carry up to a limit** | Maximum meals carried 2 set karein. 4 unused credits ke saath eligible renewal test karein. | Naye 60 + 2 = 62 credits. Bache 2 transfer nahi hote. Limited mode mein positive limit chahiye. |
| P8.04 | **Carry all remaining meals** | Same product, eligible renewal aur Carry all remaining meals chunein. | 60 + 4 = 64 credits. Product alag hua to purane benefit ko automatic transfer na samjhein. |
| P8.05 | **Grace days / Renew within** | Grace 5 days aur Renew within 30 days rakhein. Expiry 10 tareekh ho to Use by aur Renew by padhein. | Purane eligible meals 15 tareekh tak use ho sakte hain. Renewal benefit ki window grace ke baad count hoti hai. Late renewal par benefit expire ho sakta hai. |
| P8.06 | **Maximum extra meals** | Extra limit 0 rakhkar included credits se zyada consume karne ka test karein. Phir naya plan limit 2 ke saath lein. | 0 par overdraft band. Limit 2 par eligible extra units 2 tak. Kitchen ki quantity request approval aur credit limit alag checks hain. |
| P8.07 | **Price per extra meal** | ₹70 set karke 2 chargeable extra credits confirm karein. Zero price wale plan ka bhi test karein. | ₹70 par ₹140 extra. Zero setting slot ka rate use karti hai. Ise free extra meal na maanein. |
| P8.08 | **Approval / Bill at renewal** | Require vendor approval for extra units aur Bill extra units at renewal or cancellation on karein. | Vendor approval ke baad eligible extra charge deferred dikhega. Renewal ya cancellation par purane account mein ek baar charge hoga. Deferred off par turant charge check karein. |

> **Yaad rakhein**  Renewal at current usage ek estimate hai. Aaj ke baad aur meals khaye to quote badlega. Final benefit, remaining units aur nayi subscription ka bill settlement ke baad match karein.

<a id="p9"></a>

## P9 · Weekly menu banana

**Vendor → Menus → Weekly templates**

Meal plan quantity aur billing ke liye hai. Menu kaam aata hai customer ko batane ke liye ki us din kya milega. Is example mein Monday Lunch ka reusable menu banayenge.

| Test ID | Option | Kya karein | Kya dikhna chahiye |
|---|---|---|---|
| P9.01 | **Weekday aur slot** | Mon se Sun mein Monday chunein. Breakfast, Lunch, Dinner ke cards dekhein. Lunch par Set weekly template dabayein. | Khaali slot par Empty ya setup action milega. Saved slot par Edit template dikhega. |
| P9.02 | **Menu title** | Title “Monday Gujarati Lunch” rakhein. Pehli Dish mein “Dal Tadka” bharein. | Naam menu ko identify karega. Title 2–100 characters ka rakhein. Kam se kam ek dish ka naam chahiye. |
| P9.03 | **Dish preference** | Dal Tadka ko Vegetarian rakhein. Alag dish ke liye Non-Vegetarian ya Custom preference try karein. | Har dish ki apni category hoti hai. Custom ke saath Jain, Vegan ya No onion jaisa clear label dein. |
| P9.04 | **Description or sides** | Dal ke saath “Jeera rice aur salad” likhein. Add dish se Roti, Sabzi aur Chaas jodein. | Ek slot mein kai dishes dikhengi. Menu mein 1–30 dishes rakhein. Description optional hai. |
| P9.05 | **Remove dish / Cancel** | Galat row Remove dish se hatayein. Cancel karke dobara kholein. Ab ek baar sabhi names blank chhodkar save try karein. | Unsaved change cancel ho jayega. Empty menu par Add at least one dish ka message milega. |
| P9.06 | **Save menu** | Save menu karein. Tuesday par switch karein, phir Monday par lautkar Edit template se Dal ko Kadhi karein. | Monday Lunch update hoga. Monday Dinner ya Tuesday Lunch ko khud nahi badalna chahiye. |
| P9.07 | **Customer check** | Linked Riya ke Home → Kitchen menu → Weekly mein Monday Lunch kholein. | Published template ki dish list milegi. Weekly template se actual number of dabbay change nahi hote. |

> **Yaad rakhein**  Public storefront par bhi wahi menu chahiye to Marketplace mein Show menu entries select karke Publish storefront karein. Private weekly template aur public listing ka approval alag hai.

<a id="p10"></a>

## P10 · Aaj ka special menu aur Revert

**Vendor → Menus → Daily menus**

Monday ke weekly Lunch mein Kadhi hai. Ek khaas Monday ko Paneer dena hai. Usi date ka daily menu use karein taaki baaki Mondays ka template bacha rahe.

| Test ID | Option | Kya karein | Kya dikhna chahiye |
|---|---|---|---|
| P10.01 | **Menu date** | Date picker mein woh Monday select karein. Lunch card ka source dekhein. | Daily override ho to Daily menu. Warna From weekly template. Dono missing hon to Not set. |
| P10.02 | **Set / Edit daily menu** | Khaali card par Set daily menu ya dishes wale card par Edit daily menu chunein. Title “Special Lunch” aur Paneer add karke Save menu karein. | Us date ka Lunch daily source se aayega. Dinner aur agle Monday ka weekly template same rahega. |
| P10.03 | **Filter by preference** | All preferences, Vegetarian, Non-Vegetarian aur Custom select karke dishes compare karein. | Matching dishes dikhengi. Filter se dish delete nahi honi chahiye. Poora menu edit karne se pehle All preferences wapas lagayein. |
| P10.04 | **Apply weekly to 7 days** | Ek start date select karein. Us period ke beech mein ek daily special pehle banayein. Apply weekly to 7 days dabayein. | Selected date se agle 6 din tak available weekly slots copy honge. Existing daily special overwrite nahi hona chahiye. Applied slots count dekhein. |
| P10.05 | **Copy ya live fallback** | Weekly template ka naam badlein. Ek copied daily card aur ek aisi date kholein jahaan daily copy nahi hai. | Copied daily entry apni value rakh sakti hai. Fallback date updated weekly template dikhayegi. |
| P10.06 | **Revert** | Daily source wale Lunch par Revert dabayein. Wahi date aur slot phir kholein. | Sirf us din ka override hatega. Weekly template ho to woh dikhega, warna Not set. Revert weekly template delete nahi karta. |
| P10.07 | **Customer Today** | Aaj ke slot par special banakar Riya se Home → Kitchen menu → Today refresh karayein. Weekly bhi compare karein. | Today mein aaj ki dishes. Weekly mein weekday wala normal version. Unpublished slot par khaali message sahi hai. |

> **Yaad rakhein**  Ek hi date ke menu mein 5 dishes ka matlab 5 credits nahi hai. Qty aur credits Meal plans ya customer ke subscription schedule se nikalte hain.

<a id="s1"></a>

## S1 · Customer ko plan dena

**Vendor → Subscriptions → Assign subscription**

Plan ek reusable offer hai. Subscription us offer ki Riya ke saath hui deal hai. Usi template ko Kavya ko alag start date aur agreed price par de sakte hain.

| Test ID | Option | Kya karein | Kya dikhna chahiye |
|---|---|---|---|
| S1.01 | **Shuruaat** | Subscriptions se Assign subscription kholein. Customers ke profile se Assign plan aur Meal plans se Assign bhi try karein. | Jahaan se aaye hain, us hisaab se plan ya customer pehle se chuna mil sakta hai. Khaali CRM se pehle Add customer karein. |
| S1.02 | **Customer aur template** | Riya aur ₹700 Daily Lunch chunein. Phir Custom subscription (no template) try karein. | Template se saved details bharengi. Custom mein isi customer ke liye price, dates, schedule aur preference khud de sakte hain. |
| S1.03 | **Start aur end** | Start date 10 May, validity 7 daalein. Explicit expiry date mein 18 May try karein. Test ke liye future year lein. | 7 din ka normal end 16 May hai. Valid override se end 18 May. Start se pehle expiry nahi honi chahiye. |
| S1.04 | **Price aur billing** | Prepaid quantity, Fixed-price period ya Pay per delivery chunein. Daily, Weekly, Monthly ya One-time / Prepaid frequency dekhein. | Agreed contract price, slot rate aur included credits ko P5–P6 ke example se milayein. Auto estimate ka start day check karein. |
| S1.05 | **Food aur notes** | Vegetarian, Non-Vegetarian ya Custom chunein. Custom mein Jain aur Notes mein “No onion, gate 2” likhein. | Saved subscription mein yahi preference aur notes milne chahiye. Custom ko khaali chhodkar validation bhi dekhein. |
| S1.06 | **Slots** | Lunch Mon–Fri, Qty 1, Rate ₹100 aur Dinner Sat–Sun, Qty 2, Rate ₹120 set karein. Phir saare slots off karke dekhein. | Weekday ko sirf ek lunch, weekend ko do dinner. Bina ek bhi slot ke normal assignment rukega. |
| S1.07 | **Activation** | Aaj ki start date par Activate immediately on rakhein. Doosre test mein off ya future start lein. | Eligible plan pehle case mein Active, doosre mein Scheduled. Advance approval ho to delivery schedule ke liye S7 dekhein. |
| S1.08 | **Duplicate test** | Ussi customer aur date range par same weekday Lunch dobara dene ki koshish karein. Phir alag Breakfast slot try karein. | Takrata hua slot reject hona chahiye. Free slot ke saath doosri valid subscription ban sakti hai. |

> **Yaad rakhein**  Cancel se adhura form band hota hai. Saved subscription band karne ka alag action S2 mein hai. Duplicate test hamesha alag test account mein karein.

<a id="s2"></a>

## S2 · Schedule aur subscription ka status

**Vendor → Subscriptions → customer aur plan ki row**

Scheduled matlab aage shuru hogi. Active chal rahi hai. Paused mein temporary break hai. Expired ka term khatam ho gaya. Cancelled mein future service rok di gayi hai.

| Test ID | Option | Kya karein | Kya dikhna chahiye |
|---|---|---|---|
| S2.01 | **List aur search** | All, Active, Expiring, Paused, Scheduled, Expired, Cancelled chunein. Customer or plan mein Riya ya Lunch search karein, phir pages badlein. | Sahi naam, meals, validity, price aur status mile. Blank result ho to search saaf karke All karein. |
| S2.02 | **Details** | Riya ka plan kholein. Open customer CRM profile, Contract price (locked), Original expiry aur Effective expiry dekhein. | Extensions ke baad effective date badal sakti hai. Original date aur purani deal ka price reference ke liye rehte hain. |
| S2.03 | **Activate** | Aaj se shuru hone wali Scheduled entry chunein. Activate karein aur refresh karein. | Eligible subscription Active hogi. Payment hold ho to account ki approval bhi check karein. |
| S2.04 | **Pause / Resume** | Active subscription Pause karein. Paused filter mein dekhein. Baad mein Resume karein. | Break ke dauraan normal service rukti hai. Resume ke baad aage ki dates aur applicable extension check karein. |
| S2.05 | **Edit schedule** | Eligible subscription mein Edit schedule → Dinner enable karein. Qty 2, Tue/Thu chunein, Save schedule karein. | Aane wale matching slots badlenge. Purana contract price aur confirmed history wahi rahegi. Migrated plan par bhi pehla schedule yahin set karein. |
| S2.06 | **Extend expiry** | End date wale eligible plan par Days to add 3 aur reason “Kitchen repair” daalein. Zero aur 366 bhi try karein. | Effective end 20 se 23 tareekh. Manual extension 1–365 din. Extra din ka matlab automatic extra meal credits nahi hai. |
| S2.07 | **Teen views** | Upcoming schedule, Leave & extra requests aur Lifecycle log kholein. | Planned quantity/status, leave/extra ka decision aur Activate/Pause jaise events ki effective dates alag dikhti hain. |
| S2.08 | **Cancel subscription** | Sirf disposable Active, Paused ya Scheduled plan par reason dein. Pehle dialog band karein, phir Confirm cancellation karein. | Future service rukegi. History rahegi. Unused units, deferred charges aur koi refund alag se check karein. Auto bank refund expect na karein. |

> **Yaad rakhein**  Pause poore plan par hai. Ek Lunch ke liye Skip meal, kai din ke liye Request vacation aur poora plan band karne ke liye cancellation chunein.

<a id="s3"></a>

## S3 · Ek meal ya kai meals skip karna

**Customer → Home → Meal plans & self-service → Skip meal • Vendor → Skip meals**

Riya ke 30 credits mein se 10 use hue. Kal Lunch nahi chahiye. Agar skip allowed hai to kal ka Lunch skip karne ke baad 20 hi credits bachenge. Expiry ka rule alag hai.

| Test ID | Option | Kya karein | Kya dikhna chahiye |
|---|---|---|---|
| S3.01 | **Pehle check** | Customer se Meal and leave policies aur Today & upcoming dekhein. Active ya Scheduled plan ka aage ka Lunch chunein. | Slot schedule mein hona chahiye. Disabled policy ya deadline guzarne par normal skip nahi hoga. |
| S3.02 | **Sirf ek Lunch** | Skip meal → From date aur To date dono kal rakhein. Meal slot Lunch, reason “Office lunch” dekar Submit request dabayein. | Valid skip seedha apply hota hai. Upcoming schedule mein SKIPPED dekhein. Dinner pehle ki tarah rehna chahiye. |
| S3.03 | **All slots** | Doosre din Breakfast, Lunch aur Dinner wale plan par All slots chunein. | Us din ke sabhi eligible slots skip. Jo slot us din tha hi nahi us par kuch nahi katega. |
| S3.04 | **Date range** | Mon–Wed, sirf Lunch chunein. Beech mein Tuesday ko Lunch off rakhein. | Sirf Monday aur Wednesday ke Lunch badlenge. Delivery ya quantity count mein Tuesday add nahi hona chahiye. |
| S3.05 | **Galat date** | Kal se pehle ki To date, past date, 63 din se lambi range ya pehle se delivered meal try karein. | Invalid range par action rukega. Pehle se delivered meal ko is form se wapas nahi kar sakte. |
| S3.06 | **Deadline cross** | P2 mein fixed cutoff set karein. Uske baad customer se usi meal ka skip try karein. | Customer ko cutoff ki restriction milegi. Relevant kitchen time aur meal date se compare karein. |
| S3.07 | **Vendor override** | Vendor se subscription → Skip meals, From/To, All subscription slots ya ek slot chunein. Zaroorat ho tabhi Vendor override on karke Confirm skip karein. | Vendor cutoff bypass kar sakta hai. Ye control customer ko nahi milta. Pehle se delivered slot par use na karein. |
| S3.08 | **Extension** | Per skipped slot rule aur do eligible slots ke saath expiry compare karein. Ek hi skip dobara try karein. | Pehli baar do slots ke liye +2 din. Dobara usi slot par doosri extension ya credit deduction nahi honi chahiye. |

> **Yaad rakhein**  Future service ke liye Upcoming schedule dekhein. Customer ka Meals calendar delivery history ke liye hai. Dono jagah ek waqt par ek jaisi row aana zaroori nahi.

<a id="s4"></a>

## S4 · Vacation ya sirf ek slot ki leave

**Customer → Request vacation • Vendor → Meal requests → Vacations & leave**

Riya Tuesday se Thursday travel kar rahi hai. Agar teeno din kitchen chalti hai to all-meals leave teeno din ko cover karti hai. Sirf Lunch chunein to Dinner jaari rahega.

| Test ID | Option | Kya karein | Kya dikhna chahiye |
|---|---|---|---|
| S4.01 | **Rule padhein** | Customer Home par Meal and leave policies mein approval, notice hours aur maximum days dekhein. | Disabled mein leave aage nahi badhegi. Automatic aur approval-required ka result alag hai. |
| S4.02 | **Request vacation** | Start date Tuesday, End date Thursday, Scope All meals aur reason “Out of town” dein. Submit request karein. | Approval rule mein Pending request dikhegi. Decision se pehle approved leave maan kar prep count kam na karein. |
| S4.03 | **Slot leave** | Ek doosri free date par Lunch only chunein. Vendor se bhi Schedule leave → Starts on, Ends on, Scope → Submit leave try karein. | Allowed date par sirf selected slot cover hoga. Automatic policy mein seedha approved result mil sakta hai. |
| S4.04 | **Approve** | Vendor Pending only mein naam, date aur scope dekhe. View subscription se check kare, phir Approve kare. | Customer ko Approved milega. Affected schedule ON_LEAVE aur preparation count mein kami check karein. |
| S4.05 | **Reject** | Alag pending request par Reject karein. All history aur customer Requests & holidays kholein. | Rejected request history mein rahegi. Normal schedule aur credit par leave ka benefit nahi judega. |
| S4.06 | **Cancel** | Customer Requests & holidays mein pending leave ke saamne Cancel dabayein. | Request withdraw hogi. Vendor ke Pending only se hatni chahiye. Approved leave ko pending maan kar cancel na karein. |
| S4.07 | **Rules test** | Existing approved leave ki dates dobara bhejein. Notice se kam time aur maximum se ek din zyada bhi try karein. | Overlap, kam notice aur lambi leave ko alag-alag reject hona chahiye. Sahi date range se phir try karein. |
| S4.08 | **Expiry** | Per affected day rule mein teen din Lunch aur Dinner dono ki leave approve karein. | Teen alag eligible dates par +3 din, chhe meals ke liye +6 nahi. Consumption nahi badhna chahiye. |

> **Yaad rakhein**  CRM mein On Vacation status aur dated leave ke checks alag karein. Specific din aur meal rokne ke liye subscription schedule mein actual leave verify karein.

<a id="s5"></a>

## S5 · Kal zyada ya kam dabbe chahiye

**Customer → Extra meal • Vendor → Meal requests → Extra meal requests**

Kal ke Lunch mein 3 dabbe booked hain. Do guests aa rahe hain to 2 extra maangein. Agar sirf 2 dabbe chahiye to “Set new total quantity instead” chunein. Dono ko alag test dates par try karein.

| Test ID | Option | Kya karein | Kya dikhna chahiye |
|---|---|---|---|
| S5.01 | **Quantity badhana** | Customer se Extra meal kholein. Delivery date kal, Lunch, Extra meals (+) mein 2 aur Note “Guests” daalein. Submit request karein. | Purani 3 mein 2 judkar request 5 ki hogi. Pending mein kitchen ko decision lena hai. |
| S5.02 | **Naya total** | Customer se doosri date par same 3 ki booking chunein. Set new total quantity instead tick karein. New total quantity 2 dein. | Proposed total 2 hoga. Approve ke baad ek dabba kam banega. 3 + 2 wale test se compare karein. |
| S5.03 | **Zero ya fraction** | 0 ya 1.5 try karein. Bina matching schedule wale din ya galat meal slot par request try karein. | Valid positive whole meals aur sahi slot chahiye. Pura meal hatane ke liye Skip meal use karein. |
| S5.04 | **Vendor ki entry** | Vendor → subscription → Extra meal se Delivery date, slot, Extra meals (+) aur note bharein. Submit request karein. | Vendor ki taraf se bhi quantity badhane ki request ban sakti hai. Is form mein customer wala total replace toggle nahi hai. |
| S5.05 | **Pending only** | Vendor se Extra meal requests kholein. Naam, date, slot, quantity aur note dekhein. View subscription chunein. | Sahi customer ka plan khulega. Ek pending request ke hote usi slot par doosri duplicate request rukni chahiye. |
| S5.06 | **Approve** | Pehli request Approve karein. Subscriptions → Upcoming schedule aur us date ke Deliveries → Stops kholein. | Ab planned quantity 5. Aaj ke liye ho to preparation mein bhi farq dekhein. Approval ke waqt delivery complete nahi hoti. |
| S5.07 | **Reject** | Alag request Reject karein. All history aur Customer → Requests & holidays dekhein. | Decision dikhega. Purani planned quantity bani rahegi. Delivered aur used count nahi badhega. |

> **Yaad rakhein**  Ye kitchen ki taiyaari badalne ka option hai. Credit kam padne par extra units ki alag policy lagegi. Uska test D3 mein hai.

<a id="s6"></a>

## S6 · Kitchen ki chhutti

**Vendor → Meal requests → Kitchen holidays → Add holiday**

Diwali par poori kitchen band hai, ya maintenance ki wajah se sirf Breakfast band hai. Ek holiday relevant customers ko saath affect kar sakti hai. Isse sirf test kitchen par try karein.

| Test ID | Option | Kya karein | Kya dikhna chahiye |
|---|---|---|---|
| S6.01 | **Pehle note karein** | Ek test date chunein jisme Riya ka Lunch aur Dinner hai. Effective expiry, available credits aur planned meals likh lein. | Baad mein pata chalega kitne slots ruke aur end date kitni badhi. |
| S6.02 | **Poora din** | Holiday name “Kitchen break”, future date, Meal slot scope All meals (whole day) rakhein. Schedule holiday karein. | Scheduled kitchen holidays mein Full day closed dikhega. Us date ke eligible stops band, koi meal consume nahi. |
| S6.03 | **Ek slot** | Doosri date par “Lunch maintenance”, Lunch only select karein. Breakfast aur Dinner bhi check karein. | Sirf Lunch affect hoga. Baaki scheduled slots apne time par rahenge. |
| S6.04 | **Extension on** | Extend active prepaid/fixed subscription expiry by 1 day tick karein. Affected active plan ka end dekhein. | Eligible prepaid ya fixed period ka end ek din badhega. Is checkbox ko pay-per-delivery credit na samjhein. |
| S6.05 | **Extension off** | Alag din par checkbox off rakhkar holiday save karein. | No expiry extension dikhega. Close hone wale slot ke liye meal nahi katega. |
| S6.06 | **Customer view** | Riya se Home → Requests & holidays → Upcoming kitchen holidays kholein. | Naam, date aur affected scope ko vendor list se match karein. Doosri kitchen ke customer par ye holiday nahi dikhni chahiye. |
| S6.07 | **Duplicate ya past** | Same scope aur date repeat karein. Beeti hui date par nayi holiday try karein. | Duplicate ya invalid date par clear error milna chahiye. Schedule do baar cancel nahi hona chahiye. |
| S6.08 | **Remove** | Non-past holiday par Remove karein. Date ke stops aur expiry dobara dekhein. | Ab bhi eligible slots wapas mil sakte hain. Pehle mil chuke extension ke din apne aap wapas nahi katte. |

> **Yaad rakhein**  Ek customer ki trip ke liye S4 use karein. Holiday poori kitchen ke selected scope ko affect karti hai.

<a id="s7"></a>

## S7 · Subscription account ka hisaab

**Vendor → subscription detail • Customer → Home → plan → Subscription account**

Ye section un plans mein milega jinke credit rules saved hain. Purani imported entry ya doosri pricing mein wahi tabs milna zaroori nahi. Example mein 60 meals, ₹3,300 price aur ₹1,500 minimum hai.

| Test ID | Option | Kya karein | Kya dikhna chahiye |
|---|---|---|---|
| S7.01 | **Refresh account** | Vendor aur Riya se same subscription kholein. Refresh account dabayein. Network fail ho to Retry karein. | Plan ka naam, unit aur balance dekhein. Ye ek plan ka hisaab hai. Billing mein us vendor ke sab plans ka hisaab ho sakta hai. |
| S7.02 | **Approval hold** | Minimum ₹1,500 aur partial approval on rakhein. ₹1,000 ki verified receipt isi plan se link karein. | ₹2,300 due. Minimum abhi baaki hai. Awaiting approval mein delivery grant check karein. |
| S7.03 | **Approve subscription** | Isi plan ki ₹500 aur verify karein. Vendor se Approve subscription chunein. Full paid test alag plan par karein. | ₹1,800 due aur eligible 60 credits grant honge. Full verified amount approval condition ko automatically poora kar sakta hai. |
| S7.04 | **Meal balance** | 60 granted mein 10 use hue, 8 future meals ke liye reserved hain. Remaining, reserved aur free padhein. | 50 remaining, unmein se 8 reserved aur 42 free. Reserved meals abhi delivered nahi hue. |
| S7.05 | **Payment account** | Received after refunds, outstanding ya in credit, aur deferred dekhein. Extra allowance bhi padhein. | ₹1,500 receive karke ₹100 refund hua to net ₹1,400. Meal units aur rupaye alag ginte hain. |
| S7.06 | **Delivery** | Aaj ka slot aur Upcoming reservations kholein. Customer code enabled ho to customer ki screen aur vendor ka input compare karein. | Customer ko aaj ka handover code milega. Vendor usko enter karega. Complete delivery ka test D3 mein hai. |
| S7.07 | **Pause / Resume** | Customer with permission se Pause subscription aur baad mein Resume subscription dabayein. | Allowed plan par status badlega. Disabled rule par vendor se contact ka message mil sakta hai. End date policy ke hisaab se check karein. |
| S7.08 | **Payments / Ledger / Adjust** | Payments mein reports, Ledger mein Charges & adjustments aur Consumption history dekhein. Vendor se Adjust dekhein. | Customer apna record dekh sakta hai. Adjustment ke buttons vendor ke liye hain. B4–B5 mein test diya hai. |

> **Yaad rakhein**  Available credit ka ₹ symbol dekhein. Advance rupaye aur bache meal credits alag values hain. Full payment se pehle consumed meals dobara grant nahi hone chahiye.

<a id="s8"></a>

## S8 · Expiry, grace aur renewal

**Vendor → Subscriptions → Renew • Customer → Home → Request renewal**

60 meals ₹3,300 ka plan hai. 56 khaaye, 4 bache. Ek meal ki original value ₹55 hai. Neeche har rule ka test alag subscription par karein.

| Test ID | Option | Kya karein | Kya dikhna chahiye |
|---|---|---|---|
| S8.01 | **Dates padhein** | Ends 30 April aur grace 3 days rakhein. Use by aur Renew by dekhein. | Bache meals 3 May tak use ho sakte hain. Renewal benefit ke liye alag last date hai. Grace extra meals nahi deta. |
| S8.02 | **Estimate** | Renewal at current usage mein unused credit, to carry aur adjustment dekhein. Grace mein ek aur meal lene ke baad Refresh account karein. | Pehle 4, ab 3 unused. Money rule mein ₹220 se ₹165 ka estimate hoga. Final benefit closing par depend karta hai. |
| S8.03 | **Customer request** | Eligible plan par Request renewal → confirm karein. Vendor Support mein request dekhein. | Request vendor tak pahunchegi. Actual nayi term ko subscription detail mein alag se verify karein. |
| S8.04 | **Vendor Renew** | Eligible Active, Paused ya Expired plan par Renew karein. Renewal price ₹3,300, prepaid credits 60, validity 30 days → Confirm renewal. | Nayi term ka link ya Next term from dikhega. Ek hi purane plan ki doosri renewal rukni chahiye. |
| S8.05 | **Jaldi renewal** | Purani term khatam hone se pehle renew karein. Grace ka end 3 May hai. | Agla term 4 May se shuru hona chahiye. Beech ki consumption settle hone par final eligible benefit check karein. |
| S8.06 | **Chaar outcomes** | 4 unused par same product aur time window ke andar P8 ke chaar rules compare karein. | Money par ₹3,080 aur 60 meals. Full carry 64, limit 2 par 62, expire par 60. Carry ke saath wahi paisa dobara adjust nahi hota. |
| S8.07 | **Late / different product** | Renew by ke baad ya alag product ke saath compare karein. Purane account ki deferred extras bhi dekhein. | Purana benefit transfer nahi hona chahiye. Purani deferred extra amount purane account par ek baar jud sakti hai. |
| S8.08 | **Sync schedules & expiry** | Vendor Overview ka Sync schedules & expiry dabayein. Expired list, balances aur upcoming schedule refresh karein. | Dates aur status update ho sakte hain. Dobara sync karne par charge ya grant duplicate nahi hona chahiye. |

> **Yaad rakhein**  Daily sync ka button use karein. Is version mein alag background worker nahi hai. Expiry ke baad bina sync bhi purani eligibility ko dobara use karne ki umeed na rakhein.

<a id="d1"></a>

## D1 · Aaj ke delivery stops

**Vendor → Deliveries → Stops**

Ek stop Riya ke ghar ka Lunch hai. Qty 3 ho to kitchen ko 3 dabbe banane hain, delivery list mein ye ek hi stop ho sakta hai. Aaj, kal aur beeti date alag dekhein.

| Test ID | Option | Kya karein | Kya dikhna chahiye |
|---|---|---|---|
| D1.01 | **Service date** | Aaj chunein, phir kal. Refresh stops dabayein. | Due aur abhi unconfirmed stop Pending, future ka Scheduled. List kholne par relevant schedule taiyaar hota hai. |
| D1.02 | **All meals** | Breakfast, Lunch aur Dinner ko ek-ek karke chunein. Phir All meals par lautein. | Selected slot ke stops aur quantities check karein. Meal-wise prep count ko Overview se same date par milayein. |
| D1.03 | **Naam aur area** | Search name, phone or address mein Riya, phone ka hissa ya society ka naam try karein. Area Vesu chunein. | Matching area ke customer milenge. Filters saath lagte hain. Kuch na mile to search aur area dono hataayein. |
| D1.04 | **Status** | All statuses, Pending, Scheduled, Delivered, Failed, Skipped aur Cancelled check karein. | Failed mein unsuccessful attempt, Skipped mein skip ya leave aur Cancelled mein roke gaye slots mil sakte hain. |
| D1.05 | **Customer aur route** | Customer filter se Riya aur Route se South Lunch chunein. All customers aur All routes bhi dekhein. | Sirf matching stops. Kisi aur route ka customer chunein to empty result sahi hai. |
| D1.06 | **Sort aur pages** | Sort by mein slot, route, area aur name try karein. Badi list par Previous aur Next se page badlein. | Kram badlega. Isse saved route order ya delivery status nahi badalna chahiye. |
| D1.07 | **Contact aur proof** | Address ke Navigate, phone ke Call, saved Proof aur History links check karein. Test mein call aage connect na karein. | Device ka maps ya dialer khul sakta hai. Proof recorded URL par aur History actions par le jaata hai. |

> **Yaad rakhein**  Stop missing ho to date, filters, Active customer, subscription approval, weekday, quantity, leave, holiday aur expiry ek-ek karke dekhein. Phir Overview se sync karein.

<a id="d2"></a>

## D2 · Deliver, Fail aur galti sudhaarna

**Vendor → Deliveries → Stops → Delivery decision**

Pehle ek test lunch ka balance note karein. ₹100 rate aur quantity 2 par Pay per delivery ka ₹200 charge hoga. Prepaid mein policy ke hisaab se units use honge.

| Test ID | Option | Kya karein | Kya dikhna chahiye |
|---|---|---|---|
| D2.01 | **Deliver** | Pending par Deliver chunein. Actual Quantity 2, optional HTTPS Proof URL aur Notes daalein. Pehle Close, phir dobara kholkar Confirm karein. | Close se kuch save nahi hoga. Confirm se Delivered, History aur customer Meals mein result dekhein. |
| D2.02 | **Validation** | Quantity 0, invalid proof link, future confirmation ya insufficient prepaid balance try karein. | Invalid delivery complete nahi honi chahiye. Past record par date dobara dekhkar hi confirmation dein. |
| D2.03 | **Fail** | Alag pending slot par Fail aur note “Gate closed” dein. Confirm karein. | Failed status dikhega. Reserved units release ho sakte hain. Is attempt se delivery charge ya consumption nahi hona chahiye. |
| D2.04 | **Skip / Cancel** | Pending ya Scheduled slot par Skip try karein. Doosre slot par Cancel, reason “Duplicate run” aur Confirm karein. | Ek slot skip ya cancel hoga. Isse poora subscription band nahi hota. Customer ka cutoff wala skip S3 mein hai. |
| D2.05 | **Reverse** | Unsettled test account par galat delivered quantity ki row se Reverse, reason “2 ki jagah 1 diya” aur Confirm karein. | Purani entry history mein rahegi. Opposite entry units ya linked charge ko wapas balance karegi. Slot Cancelled ho sakta hai. |
| D2.06 | **Reopen** | Failed ya eligible reason wali Cancelled row par Reopen karein. Reason dein aur sahi Qty 1 se Deliver karein. | Fresh decision record hoga. ₹100 rate par final net charge ₹100 aur ek actual delivery honi chahiye. |
| D2.07 | **Do baar click** | Successful delivery ke baad refresh karein. History aur Billing ya Consumption history dekhein. | Ek hi confirmation se do charges ya do meal deductions nahi hone chahiye. Closed plan mein zaroorat par manual adjustment dekhein. |
| D2.08 | **Bulk action** | Bina code wale 2 Pending stops select karein. Deliver selected ya alag batch par Fail selected try karein. | Ek batch mein zyada se zyada 20. Sab valid hon to saath save. Error par poora batch check karke hi retry karein. |

> **Yaad rakhein**  Cancel, Reverse aur Reopen mein saaf reason likhein. Proof ke liye sirf restricted test link use karein. Customer ka real photo public URL par na daalein.

<a id="d3"></a>

## D3 · Customer code aur extra credits

**Subscription account → Delivery • Customer aur Vendor ki alag screens**

Jab handover par code zaroori ho, customer code dekhta hai aur vendor enter karta hai. Normal dispatch mein credits kam hon to yahan extra policy ke hisaab se decision liya ja sakta hai.

| Test ID | Option | Kya karein | Kya dikhna chahiye |
|---|---|---|---|
| D3.01 | **Code dekhein** | Code-enabled plan par linked customer se aaj ki reservation kholein. At handover share ke paas current code dekhein. | Aaj ka code customer ko milega. Code lagbhag 5 minute mein badalta hai. Fresh code ke liye refresh karein. |
| D3.02 | **Galat code** | Vendor Delivered quantity 1 aur jaan-boojhkar galat test code se Confirm delivery try karein. | Handover complete nahi hona chahiye. Balance check karein. Offline ya bulk confirmation se code bypass nahi hona chahiye. |
| D3.03 | **Sahi handover** | Sahi Customer code, actual quantity aur optional reason dekar Confirm delivery karein. | Reservation complete, credits ek baar use. Stops mein alag se phir Deliver karne ki zaroorat nahi hai. |
| D3.04 | **Mark failed** | Naye slot par Reason or exception mein “Customer unavailable” likhkar Mark failed karein. | Attempt Failed milega. Delivered count aur used credits bina handover ke nahi badhenge. |
| D3.05 | **Approve extra units** | 1 credit bacha hai. 1 credit per meal par allowed 2 meals ka handover karein. Limit 2, extra rate ₹55 aur approval on rakhein. | Ek normal aur ek extra unit. Approval zaroori ho to Approve extra units ke baad hi extra accept ho. ₹55 extra check karein. |
| D3.06 | **Owner exception** | Positive limit se zyada ki eligible delivery par owner se dono approval boxes aur reason “Approved guest portion” try karein. | Authorized single exception save ho sakta hai. Bina reason, manager se ya zero limit par exception allow nahi hona chahiye. |
| D3.07 | **Charge timing** | Same example immediate aur bill-at-renewal rules wale alag plans par dekhein. | Pehle mein ₹55 abhi lagega. Doosre mein deferred dikhna chahiye. Renewal ya cancellation par purana account ek hi baar charge ho. |

> **Yaad rakhein**  Code ko checklist, notes, screenshot ya chat mein kabhi save na karein. Dabba milne par hi customer se current code lein.

<a id="d4"></a>

## D4 · Route order aur offline kaam

**Vendor → Deliveries → Routes / Stops**

South Lunch route mein pehle Riya, phir Kavya aur phir Aman. Ye saved stop order hai. Isse live rider tracking ya automatic shortest route assume na karein.

| Test ID | Option | Kya karein | Kya dikhna chahiye |
|---|---|---|---|
| D4.01 | **New route** | Routes → New route kholein. Route name South Lunch aur Route area Vesu bharein. | Available customers ki list milegi. Customers na hon to pehle CRM mein test entries banayein. |
| D4.02 | **Order kaise set karein** | Pehle Riya phir Kavya phir Aman chunein. Galat order ho to unselect karke sahi kram mein chunein. Save route karein. | Stop numbers 1, 2, 3 aur saved count check karein. Stops mein route se filter karke order verify karein. |
| D4.03 | **Edit route** | Naam badlein. Kavya ko pehle South se hata kar save karein, phir North route mein jodein. | Ek customer ka active route ek waqt par ek rahega. Past deliveries ka original reference safe hona chahiye. |
| D4.04 | **Archive route** | Sirf test route par Archive route dabayein. Confirmation cancel karein, phir sahi route confirm karein. | Route active use se hatega. Customer profiles aur purani delivery history rehni chahiye. |
| D4.05 | **Offline entry** | Stops pehle online load karein. Test device ka internet band karke normal non-code operation confirm karein. | Offline aur Waiting to sync dekhein. Abhi customer ko server update milna zaroori nahi. Page khula rakhein. |
| D4.06 | **Retry sync** | Network wapas laayein. Pending queue dekhein. Zaroorat par Retry sync karein. Customer Meals refresh karein. | Successful operation queue se hatega aur sirf ek baar record hoga. Rejected batch ko check karke hi phir try karein. |
| D4.07 | **Remove** | Ek unsent test batch par Remove karein aur confirmation dekhein. | Unsent action hat sakta hai. Pehle se saved delivery ko wapas karne ka option D2 ka Reverse hai. |

> **Yaad rakhein**  Queue isi browser, user aur business ke liye hai. Online hone se pehle storage clear na karein. Naya offline app launch, codes aur maps ke liye offline support assume na karein.

<a id="b1"></a>

## B1 · Billing ka khata kaise padhein?

**Vendor → Billing → Financial overview • Customer → Billing → Your account**

Riya ka starting balance ₹0 hai. ₹700 plan aur ₹200 receipt ke baad ₹500 dene hain. Agar usne ₹800 diye hote to ₹100 advance hota. Neeche ke amounts ₹ mein hain.

| Test ID | Option | Kya karein | Kya dikhna chahiye |
|---|---|---|---|
| B1.01 | **All customers** | Vendor se Billing kholein. All customers par summary aur Customer accounts dekhein. Phir Riya select karein. | Pehle vendor ka total aur phir sirf Riya ka khata. Customer ko apna hi khata dikhega. |
| B1.02 | **From / Through** | Pehle poora month, phir sirf payment wali date chunein. Purana ₹700 charge range ke pehle ka rakhein. | Range ke andar ki collections dikhenge. Ledger ke Carried forward mein purane balance ka effect rahega. |
| B1.03 | **Outstanding / Advance** | Do alag customers mein ek se ₹200 aur doosre se ₹800 receive karein. Dono ka ₹700 charge ho. | Pehle par ₹500 outstanding. Doosre par ₹100 advance. Ek customer ka advance doosre ka bill settle nahi karta. |
| B1.04 | **Charges / Collected / Refunded** | ₹700 charge, ₹200 receipt aur ₹50 refund same range mein check karein. | Charges ₹700, Collected ₹200, Refunded ₹50. Net ₹150 mila. Ab ₹550 dene hain. |
| B1.05 | **Overdue** | Due date nikal chuke unpaid invoice aur future due date wale invoice ko compare karein. | Overdue mein past-due unpaid amount dekhein. Har outstanding amount late nahi hota. |
| B1.06 | **Invoices / Receipts** | Invoice row aur receipt row kholein. Invoice period, due by, applied, lines aur payment ke After refunds dekhein. | Range se overlap karne wale invoice ka current paid status milega. Receipt mein original aur refund ke baad ki amount compare karein. |
| B1.07 | **Ledger** | Carried forward se shuru karke har charge jodein aur har receipt ghataayein. Closing balance dekhein. | Positive matlab customer ko dena hai, negative matlab advance. Imported payment pehle se opening mein ho to dobara na ghataayein. |

> **Yaad rakhein**  Date range badalne se transactions delete nahi hote. Total mismatch par ek customer, same through date aur imported opening se dobara hisaab karein.

<a id="b2"></a>

## B2 · Invoice aur automatic billing

**Vendor → Billing → Customer account → New invoice**

Invoice existing billable items ko ek document mein dikhata hai. ₹700 prepaid charge pehle hi lag chuka ho to invoice ke baad ₹1,400 due nahi hona chahiye.

| Test ID | Option | Kya karein | Kya dikhna chahiye |
|---|---|---|---|
| B2.01 | **Invoice period** | Issue an invoice mein DAILY aur service date chunein. WEEKLY ke liye Monday aur MONTHLY ke liye mahine ki 1 tareekh dein. | Week ya month ke galat start par validation milni chahiye. Sahi start se period banega. |
| B2.02 | **Custom range** | CUSTOM → Start date 5 May, Custom end 15 May, Due date 22 May dein. 14 May due date bhi try karein. | End se pehle due date reject hogi. Custom range mein dono ends mila kar adhiktam 367 dates hain. |
| B2.03 | **Issue invoice** | Eligible unbilled items wale period ko Issue invoice karein. Invoice number, lines, total aur due date kholein. | Naya invoice milna chahiye. Wahi period repeat karne par pehle ki lines dobara bill nahi hongi. |
| B2.04 | **Baad ki entry** | Ussi period ki ek nayi valid charge entry ke baad phir invoice banayein. | Sirf bachi hui unbilled line ka naya document ban sakta hai. Purane invoice ki total dobara add nahi hogi. |
| B2.05 | **Pricing check** | Prepaid, fixed period aur per-delivery teen accounts compare karein. Per delivery par ₹100 ke 2 meals deliver karein. | Prepaid purchase ek baar. Fixed mein agreed amount per contract cycle. Per delivery mein confirmed Qty 2 ka ₹200. |
| B2.06 | **Automatic billing** | Owner se Automatic → OFF, DAILY, WEEKLY, MONTHLY options dekhein. Test kitchen par ek cadence chunein. | Enabled hone par workspace khulne se complete ho chuke periods process ho sakte hain. OFF mein manual invoice use karein. |
| B2.07 | **Run now** | Automatic enabled ho aur purane unbilled items hon to Run now karein. Dobara run karke counts milayein. | Ek run mein per customer 12 tak closed periods. Default due issue ke 7 din baad. Ongoing period ko pehle band hone dein. |

> **Yaad rakhein**  Sab logged out hon to unattended billing timer assume na karein. Test ke baad apni pehle wali cadence wapas set karein. Original fixed cycle aur invoice filter do alag dates ho sakti hain.

<a id="b3"></a>

## B3 · Receipt, partial payment aur advance

**Vendor → Billing → customer → Record payment**

Paise sach mein milne ke baad hi Record payment karein. Yahan sample entries sirf test data mein daalein. Agar Riya pehle se Report payment kar chuki hai to B4 dekhein.

| Test ID | Option | Kya karein | Kya dikhna chahiye |
|---|---|---|---|
| B3.01 | **Amount aur date** | ₹700 due par Amount 200.50 aur sahi Payment date daalein. 200.505, zero aur negative amount test karein. | Rupaye mein do decimal tak. ₹200.50 save hone par ₹499.50 due rahega. Invalid amount save nahi hona chahiye. |
| B3.02 | **Method** | CASH, UPI, BANK_TRANSFER, CHEQUE aur OTHER options dekhein. Example mein UPI aur Reference TEST-UPI-101 dein. Notes mein “First part” likhein. | Receipt mein amount, date, method aur reference milna chahiye. Method chunne se paise bank se transfer nahi hote. |
| B3.03 | **General receipt** | Subscription field mein General receipt chhodkar Save payment karein. | Customer ke khate mein payment judegi. Isse specific plan ki minimum payment condition poori nahi hoti. |
| B3.04 | **Linked receipt** | Doosri valid receipt mein sahi subscription select karein. Payment account refresh karein. | Isi plan ke verified payment mein amount ginni chahiye. Approval pending ho to S7 bhi dekhein. |
| B3.05 | **Allocate** | Bina opening due ke do invoices ₹300 aur ₹400 rakhein. Oldest due first ke saath ₹350 receive karein. | Pehla ₹300 settled aur doosre mein ₹50 applied. Doosra ₹350 balance. Selected invoice option se doosri priority bhi try karein. |
| B3.06 | **Opening dues** | ₹100 purana opening due, ₹300 current invoice, ₹250 receipt rakhein. | ₹100 opening ko cover karne ke baad ₹150 invoice ke liye. Net ₹150 due. Historical payment ko phir enter na karein. |
| B3.07 | **Advance** | ₹700 bill par ₹800 receive karein. Ledger aur Advance card dekhein. | ₹100 future use ke liye credit. Agla ₹60 charge lagne par ₹40 advance rehna chahiye. |
| B3.08 | **Duplicate receipt** | Same vendor, same method aur same non-empty reference phir submit karein. Pehle receipts refresh karein. | Duplicate reject hona chahiye. Timeout par reference badal kar wahi real payment dobara capture na karein. |

> **Yaad rakhein**  Reference se ek payment trace hoti hai. Har genuine test transaction ke liye naya reference lein. Existing payment ko report aur manual receipt dono tareekon se record na karein.

<a id="b4"></a>

## B4 · UPI aur payment verification

**Customer → Billing / Subscription account → Payments • Vendor → Payments**

Riya ne ₹500 transfer kiye. Woh payment report kar sakti hai. Vendor apne bank record se amount aur transaction ID milata hai. Verification ke baad hi khate ka balance badalta hai.

| Test ID | Option | Kya karein | Kya dikhna chahiye |
|---|---|---|---|
| B4.01 | **Pay by UPI** | UPI ID configured vendor ke customer Billing mein Pay by UPI dekhein. Test mein external app par payment se pehle ruk jaayein. | Supported device par UPI app khul sakta hai. ID na ho ya device support na kare to ye route available nahi hoga. |
| B4.02 | **Report payment** | Test subscription → Payments mein Amount ₹500, method UPI aur Receipt or transaction ID TEST-UTR-501 daalein. | CASH, Bank transfer, CHEQUE aur OTHER bhi available hain. Valid reference 3–100 characters ka rakhein. |
| B4.03 | **Pending** | Report payment submit karein. Vendor account refresh karke isi report ko dekhein. | Pending state dikhegi. ₹700 balance abhi bhi ₹700 hona chahiye. Report ko receipt samajhkar naya manual payment na banaayein. |
| B4.04 | **Verify receipt** | Test mein matching transaction ka simulation karein. Real case mein bank se confirm karke hi Verify receipt karein. | ₹500 verified receipt, ab ₹200 due. Billing Receipts aur subscription Payments dono mein wahi payment milni chahiye. |
| B4.05 | **Reject** | Doosre example mein amount mismatch rakhein. Vendor se Reject karein. | Rejected report history mein milegi. Due kam nahi hoga. Sahi details ke saath verified process follow karein. |
| B4.06 | **Record refund** | Refundable verified payment par Record refund → Refund ₹100 aur reason dein. Confirm posted refund sirf test data mein karein. | ₹500 receipt ka net ₹400 bachega. ₹700 charge par ₹300 outstanding. Refund ka trace bana rahega. |
| B4.07 | **Ledger** | Charges & adjustments aur Consumption history compare karein. Customer Home aur Billing bhi refresh karein. | Paise receive ya refund karne se li hui meal ki delivery history nahi badalni chahiye. |

> **Yaad rakhein**  UPI app khulna, payment report hona aur verified receipt banna teen alag steps hain. Test ke liye real paisa bhejne ki zaroorat nahi hai.

<a id="b5"></a>

## B5 · Correction, reminders aur PDF

**Vendor → Billing / Subscription account → Adjust • Customer → Billing**

Galti kis cheez mein hai, pehle woh dekhein. Paise kam aaye to receipt correct karein. Chhoot deni ho to discount. Galat delivery hui to D2 ka Reverse. Extra meal dena hai to units check karein.

| Test ID | Option | Kya karein | Kya dikhna chahiye |
|---|---|---|---|
| B5.01 | **Additional charge** | Billing → Adjust mein Additional charge, ₹50 aur reason “Special packing” → Post adjustment karein. | ₹500 due ab ₹550. Ledger mein nayi entry dikhegi. Zaroorat par ise invoice mein include karein. |
| B5.02 | **Discount / credit** | ₹550 due par Discount / credit ₹100 aur reason “Service concession” dein. | Due ₹450. Discount cash receipt mein nahi judna chahiye. Purani charge entry safe rahegi. |
| B5.03 | **Refund / reverse** | Refund / reverse → Receipt chunein. ₹200 receipt mein se ₹50 ya poora remaining amount, reason aur Post refund confirm karein. | Partial par ₹150 net, full par ₹0 net. Available value se zyada reject. Galat receipt ke baad sahi amount nayi reference se record karein. |
| B5.04 | **Consumption units** | Vendor subscription account → Adjust → Consumption units mein 6 remaining par 2 aur reason “Replacement” dein. Phir alag test mein -1. | Pehle 8, phir 7 units. Money balance alag rahega. Signed amount zero nahi ho. Reason kam se kam 3 letters ka dein. |
| B5.05 | **Outstanding (₹)** | Account Adjust mein Outstanding (₹) aur -50 “Packing waiver” daalein. Alag test mein 50 try karein. | -50 dues ghatata hai. Positive 50 dues badhata hai. Ek hi chhoot Billing aur Account dono jagah na daalein. |
| B5.06 | **Remind** | Linked customer aur unpaid balance par Remind chunein. Customer Updates dekhein. Same din repeat try karein. | Ek local din mein ek account ko adhiktam ek in-app reminder. Customer notification preference bhi check karein. |
| B5.07 | **Download** | Invoice, receipt aur ledger statement ke PDF Download buttons jahan available hon, try karein. | Business, customer, dates aur totals screen se milayein. PDF unavailable ho to session aur server ke Chrome setup ko check karein. |
| B5.08 | **Share** | Supported device par Share dabakar share sheet dekhein. Test mein send karne se pehle cancel karein. | Native sharing na ho to PDF download karke khud attach kar sakte hain. Sirf sahi recipient ko hi document bhejein. |

> **Yaad rakhein**  Refund entry books mein record hai. Actual cash ya bank refund alag handle hota hai. Test ke liye real customer ke financial records kabhi na badlein.

<a id="c1"></a>

## C1 · Customer Home aur My vendors

**Customer → /customer → Home**

Riya do kitchens se judi hai. Asha Lunch deti hai aur doosri kitchen Dinner. Kisi bhi change se pehle selected vendor ka naam padhein. Customer aur public marketplace ek hi navigation se milte hain.

| Test ID | Option | Kya karein | Kya dikhna chahiye |
|---|---|---|---|
| C1.01 | **My vendors** | Naya login kholein. My vendors / Add a vendor se Vendor code daal kar Request connection karein. | Pehle khaali state, phir Pending. Approval par vendor accessible hoga. Rejected ya disconnected connection alag reh sakta hai. |
| C1.02 | **Scan vendor QR from photo** | Vendor ki saved invitation QR image chunein. Ek blurry image bhi try karein. Code check karke hi request bhejein. | Clear QR se code mil sakta hai. Galat photo par error. Manual code ya /join/ link bhi use kar sakte hain. |
| C1.03 | **Switch vendor** | Asha aur doosri approved kitchen ke beech switch karein. Ek mein ₹500 due aur doosre mein zero rakhein. | Amount due, Available credit, Available plans, New alerts aur neeche ka data selected vendor ke hisaab se badlega. |
| C1.04 | **Today & upcoming** | Meal plans & self-service ke andar agle meals aur Meal and leave policies dekhein. | Aaj aur agle do hafton ke pehle kuch scheduled meals, time aur status milenge. Kuch scheduled na ho to empty message milega. |
| C1.05 | **Active & past subscriptions** | Current aur purane plans dekhein. Validity, used, meals remaining, quantity aur Next term from padhein. | Eligibility ke hisaab se Skip meal, Request vacation, Extra meal, renewal, pause aur cancellation dikh sakte hain. S3–S8 use karein. |
| C1.06 | **Kitchen menu** | Today aur Weekly mein Lunch kholein. Dishes aur preference dekhein. | Aaj ka special aur weekly template alag ho sakte hain. Menu not published ka matlab plan khatam hona nahi hai. |
| C1.07 | **Recent deliveries / History** | Latest confirmed delivery ke baad Home refresh karein. History chunein. | Recent row aur Meals calendar mein same delivered quantity milni chahiye. Poora filter test C2 mein hai. |
| C1.08 | **Updates** | Vendor se test reminder ya support reply bhejein. Riya se Updates kholkar Mark read karein. | Alert read hone par unread count ghatna chahiye. Isse dues ya ticket ka status change nahi hota. |

> **Yaad rakhein**  My plans se Meals khule to selected vendor ki Home tab chunein. Yahin self-service ke forms hain. Public website ka Home aur customer workspace ka Home alag screens hain.

<a id="c2"></a>

## C2 · Meals tab ka har option

**Customer → My plans → Meals → Delivery history**

Example ke liye is month ki 5 tareekh par 2 Lunch delivered aur 1 Dinner failed rakhein. 6 tareekh par 1 Breakfast deliver karein. Baaki month khaali ho to total 3 delivered meals honge.

| Test ID | Option | Kya karein | Kya dikhna chahiye |
|---|---|---|---|
| C2.01 | **Month** | Month field se current month chunein. Phir pichhla month select karein. | Calendar ki dates aur monthly delivered quantity nayi selection ke hisaab se load honi chahiye. |
| C2.02 | **Calendar** | 5 aur 6 tareekh ke points dekhein. Green delivered, amber pending, red failed aur grey other statuses ko samjhein. | 5 par green Lunch aur red Dinner ki entry check karein. Sirf colour par depend na karein. Row ka status bhi padhein. |
| C2.03 | **Day** | Calendar mein 5 par tap karein ya Day select karein. Phir All dates chunein. | Pehle usi din ki rows. All dates se selected month ki baaki dates wapas milengi. |
| C2.04 | **Meal** | All meals se Breakfast, Lunch aur Dinner ek-ek karke select karein. | 5 tareekh Lunch mein 2 delivered. Dinner filter mein failed attempt. 6 tareekh Breakfast mein 1 delivered. |
| C2.05 | **List** | Wahi month, date aur meal rakhkar List aur Calendar switch karein. | List se date, slot, quantity aur status jaldi compare kar sakte hain. Same filters mein records consistent hone chahiye. |
| C2.06 | **Delivered this month** | All dates aur All meals par lautein. Quantity 2 + 1 manually jodein. | Total 3. Failed Dinner, pending, cancelled ya skipped quantities ko delivered mein mat giniye. |
| C2.07 | **Proof** | Jis delivered row par Proof available hai use kholein. Bina proof wali row bhi dekhein. | Saved proof ka link milega. Har delivery par photo compulsory nahi hai. |
| C2.08 | **Report issue** | Failed Dinner ki row mein Report issue chunein. Support mein Linked to ka slot aur date dekhein. | Complaint usi meal se link ho sakti hai. Clear se reference hata sakte hain. Row hi na ho to Support se nayi complaint karein. |

> **Yaad rakhein**  No deliveries match aaye to Month, All dates, All meals aur vendor dobara check karein. Aage ka meal rokna ho to Home → Skip meal dekhein.

<a id="c3"></a>

## C3 · Plan request aur badlaav

**Customer → Home → Explore plans / Active & past subscriptions • Vendor → Support**

Ye actions pehle se connected customer ke liye hain. Public store par Subscribe now se aayi request ka vendor inbox M6 mein hai. In cases mein dono accounts khule rakhein.

| Test ID | Option | Kya karein | Kya dikhna chahiye |
|---|---|---|---|
| C3.01 | **Explore plans from…** | Kitchen ki available plans list kholein. Lunch ke din, qty, validity aur price compare karein. | Sirf available options mein se chunein. Empty list par vendor se active template check karayein. |
| C3.02 | **Request activation** | Riya se free slot wala plan chunein. Request activation par pehle confirmation cancel karein, phir send karein. | Pehli baar kuch submit nahi. Confirm par Support mein service request. Saved meal preference check karein. |
| C3.03 | **Approval** | Vendor se Support mein price aur schedule dekhkar response ke saath Approved karein. | Valid activation approval ki date se shuru ho sakti hai. Minimum advance ya payment hold phir bhi apply hoga. |
| C3.04 | **Changed price** | Test request ke baad offer ka price badlein. Alag case mein same slot ka doosra active plan rakhein. | Stale price ya overlap par decision rukna chahiye. Naya price accept karne ke liye fresh request karein. |
| C3.05 | **Request renewal** | Current eligible subscription par Request renewal bhejein. Vendor us ticket ko approve kare. | Agli eligible date ki term check karein. Ussi plan ko alag se manual Renew dobara na karein. |
| C3.06 | **Apply saved food preference** | Profile mein Jain save karein. Home se ek subscription par Apply saved food preference karein. | Vendor approve karne par selected subscription check karein. Doosre customer ya plan ki preference nahi badalni chahiye. |
| C3.07 | **Request cancellation** | Test subscription par Request cancellation confirm karein. Pehle pending, phir Approved result compare karein. | Approval se future service band honi chahiye. Purane bills aur service history check karein. Disconnect alag hai. |

> **Yaad rakhein**  Galti se wrong request bhej di ho to Support thread mein vendor ko batayein. Rejected decision ke baad actual subscription mein purani values check karein.

<a id="c4"></a>

## C4 · Profile, addresses aur notifications

**Customer → Account → Profile / Manage profile & preferences**

Riya ka ghar Vesu hai, office Adajan. Address book mein office save karna aur Asha ko wahan deliver karne ko kehna do alag kaam hain.

| Test ID | Option | Kya karein | Kya dikhna chahiye |
|---|---|---|---|
| C4.01 | **Personal details** | Full name, Mobile, City aur Default delivery address badlein. Save personal details karein, phir reload karein. | Personal profile saved message aur updated values milein. Invalid required field ke saath save rukna chahiye. |
| C4.02 | **+ Add address** | Office aur Hostel ko Saved address mein jodein. Ek unused address Remove karke save karein. | Default ke alawa 8 tak extra addresses save ho sakte hain. Reload par removed address list mein nahi hona chahiye. |
| C4.03 | **Food preference** | Vegetarian, Non-vegetarian aur Custom try karein. Custom ke Preference details mein “Jain, no onion” daalein. | Personal preference save hogi. Existing subscription par apply karne ka request C3 se bhejein. |
| C4.04 | **Dashboard notifications** | Payment reminders aur Service and support updates ek-ek karke off/on karein, save karein. | Dashboard visibility ka farq naye alert se check karein. Setting badalne se dues ya complaint history nahi mitti. |
| C4.05 | **Request this address** | Delivery location for this vendor mein Office chunein. Request this address karein. Vendor Support approve kare. | Sirf selected vendor ka delivery address check karein. Doosri kitchen mein pehle wala rehna chahiye. |
| C4.06 | **Account security** | Manage signed-in devices aur Reset password by email links dekhein. | Sessions se doosra device revoke kar sakte hain. Recovery email ke liye A4 ki setup condition check karein. |
| C4.07 | **Disconnect vendor** | Test vendor par pehle dialog cancel karein. Phir warning padhkar confirm karein. | Private access band ho jayega. Service aur dues chal sakte hain. Plan rokna tha to pehle cancellation request zaroori hai. |
| C4.08 | **Reconnect** | Same vendor code se phir request karein. Vendor se existing profile verify karke V7 ke steps se approve karayein. | Purane CRM record se link hone par wahi payment aur meal history milni chahiye. Duplicate profile nahi banna chahiye. |

> **Yaad rakhein**  Sirf ek kitchen se disconnect karne par doosri kitchen ka approved link aur signed-in account chalte rehne chahiye.

<a id="c5"></a>

## C5 · Complaint aur Support conversation

**Customer → Support → Report an issue • Vendor → Support**

Riya ko Dinner nahi mila. Delivery row maujood ho to C2 se Report issue karein. Row hi nahi hai to seedha Support mein date, meal aur problem likhein.

| Test ID | Option | Kya karein | Kya dikhna chahiye |
|---|---|---|---|
| C5.01 | **Category** | Missing meal ke liye MISSING, quality ke liye QUALITY, wrong item ke liye INCORRECT chunein. | Bill ke liye BILLING, delay ke liye LATE aur baaki issue ke liye OTHER bhi available hain. |
| C5.02 | **Subject aur description** | Subject “Dinner missing”, Description “5 May, 8 pm tak Dinner nahi mila” likhein. Linked to check karein. | Date aur meal sahi linked hon. Wrong reference ho to Clear karein. Blank required field ke saath submit rukna chahiye. |
| C5.03 | **Photo / HTTPS attachment** | Test JPEG, PNG ya WebP photo 8 MB tak chunein ya private HTTPS link dein. Oversize photo bhi check karein. | Image compress ho sakti hai. Invalid ya badi file par error. Attachment thread mein Ticket photo ya View attachment se check karein. |
| C5.04 | **Submit complaint** | Ek baar Submit complaint karein. Vendor se Refresh karke Requests & complaints mein ticket kholein. | Customer, subject, text, timing aur reference dono taraf match karein. Koi aur vendor conversation na dekh sake. |
| C5.05 | **All / Open / Closed** | Open mein pending issue kholein. All se history aur Closed se resolved conversations dekhein. | Selection par sahi conversation aur messages aayenge. Service request ka Approved ya Rejected decision bhi thread mein padhein. |
| C5.06 | **Response** | Vendor se response “Kitchen se check kar rahe hain”, Decision IN_PROGRESS, Send response karein. Customer reply bheje. | You, Customer ya Vendor label aur timestamp se pata chalega kisne kya likha. Naya reply refresh par dikhna chahiye. |
| C5.07 | **Complaint resolve** | Vendor se solution likhkar RESOLVED send karein. Customer Closed se dekhe. | Purana thread reference ke liye rahega. Phir issue hua ho to nayi complaint mein purane incident ka zikr karein. |
| C5.08 | **Service decisions** | Address, plan ya preference request par IN_PROGRESS, APPROVED ya REJECTED try karein. Approve and apply confirmation padhein. | Approval valid change apply karta hai. Rejection par original value rahegi. Apply fail ho to unresolved request ko dobara check karein. |

> **Yaad rakhein**  Sirf “refund kar diya” ka message financial entry nahi banata. Billing mein correct receipt aur refund bhi milayein.

<a id="m1"></a>

## M1 · Public website aur location

**Guest → Home → Location / Explore services**

Bina account ke bhi kitchen dhoondh sakte hain. Practice ke liye Vesu, Surat ya PIN 395007 try karein. City mil jaane ka matlab ye nahi ki wahan koi listed kitchen zaroor hai.

| Test ID | Option | Kya karein | Kya dikhna chahiye |
|---|---|---|---|
| M1.01 | **Home** | Explore services, View all, How it works aur Frequently asked questions kholein. | Area choose karna, kitchen se connect hona aur meals manage karna samajh aayega. FAQ sawal tap karke jawab dekhein. |
| M1.02 | **Search services** | Upar search mein lunch, tiffin ya milk likhein. Suggestion, Search kitchens for… aur Explore all services try karein. | Matching service ya kitchen search khul sakti hai. Unknown word par no matching services aur wapas explore ka option milega. |
| M1.03 | **Explore** | /explore par Filter services mein breakfast ya tiffin type karein. Galat text ke baad Clear search karein. | Matching categories, empty state aur phir poori list dikhni chahiye. Tiffin par area selection ya listing khulegi. |
| M1.04 | **Coming soon** | /water-can aur /milk kholein. All services ya Explore services se wapas aayein. | RO Water aur Milk ki preview milegi. Naya subscription lene ya in services ko vendor registration mein chalu karne ka option abhi band hai. |
| M1.05 | **Select location** | City, area or PIN code mein Surat, Vesu ya 395007 type karein. Arrow keys aur Enter se ek suggestion chunein. | Selected area header mein dikhega. Unknown PIN par Clear search karke doosri locality try kar sakte hain. Escape se popup band karein. |
| M1.06 | **Use my current location** | Permission dena chahein to nearby list se sahi area confirm karein. Permission deny wala case bhi try karein. | Browser ki permission par nearby areas aa sakte hain. Mana karne par manual search available rahegi. |
| M1.07 | **Change / clear** | Location mein Adajan chunein, page reload karein. Clear saved location aur Browse all services try karein. | Naya area ya cleared state dikhni chahiye. Public search location badalne se saved delivery address nahi badlega. |

> **Yaad rakhein**  Guest ko nearby kitchens dikhane ke liye published listing chahiye. Agar apni kitchen list karni ho to M5 se shuru karein. Vendor code hai to C1 se seedha request karein.

<a id="m2"></a>

## M2 · Kitchen search aur saare filters

**Public → Tiffin → area → Filters**

Riya ko Vesu mein weekly vegetarian Lunch chahiye. Pehle sirf area chunein. Phir ek-ek filter lagayein. Isse pata chalega ki kis choice par results khatam ho gaye.

| Test ID | Option | Kya karein | Kya dikhna chahiye |
|---|---|---|---|
| M2.01 | **Nearby / Featured** | Near, Featured kitchens aur View all sections jahan dikhein kholein. Ek storefront kholkar wapas aayein. | Recently viewed mein dekhi hui kitchen aa sakti hai. Clear history se recent list hategi. Favourites alag hain. |
| M2.02 | **Search vendors** | Kitchen ka naam “Asha”, dish “dal” ya locality “Vesu” search karein. Clear all ya Reset search se shuruaat karein. | Matching published kitchens dikhen. Partial ya unknown search par empty state bhi valid hai. |
| M2.03 | **Food preference** | Filters mein Vegetarian, Non-veg ya Custom try karein. Any se restriction hataayein. | Available published offers ke hisaab se list badlegi. Store par selected plan ki details bhi confirm karein. |
| M2.04 | **Meal slot aur duration** | Breakfast, Lunch, Dinner se ek slot chunein. Weekly, Monthly aur Daily ko alag test karein. Apply filters dabayein. | Weekly Lunch search mein matching plans wali kitchen dekhein. Filters band karne ke liye Close filters hai. |
| M2.05 | **Price range** | Min price ₹500 aur Max price ₹900 dein. ₹700 plan ke saath testing karein. Limits badal kar phir compare karein. | Price filter plan ki quoted price se compare karein. ₹700 package ka per-meal ₹100 hona alag baat hai. |
| M2.06 | **Distance / rating** | Area chuna ho to Within distance 5 km try karein. Rating available ho to Minimum rating 3, 4 aur 4.5 compare karein. | Distance locality centre ka estimate hai. Bina verified reviews ke kuch rating controls ya stars nahi dikhenge. |
| M2.07 | **Sort vendors** | Name A–Z, Lowest price aur location ke saath Nearest first chunein. Reviews par Top rated aur Most reviewed dekhein. | Ordering criterion ke hisaab se kitchen order badlega. Location aur reviews ke bina kuch choices missing hona sahi hai. |
| M2.08 | **Reset aur pages** | Reset filters, Apply filters, Clear all aur Previous page / Next page use karein. No listings mein Change area ya Select location karein. | Filters clear honge. Network error par Try again. Public listing na mile to Connect with a vendor code try kar sakte hain. |

> **Yaad rakhein**  Card ka From sabse kam listed price ho sakta hai. Har plan ko usi daam ka assume na karein. New requests paused aur Outside your delivery area bhi dekhein.

<a id="m3"></a>

## M3 · Store, favourites aur comparison

**Public → kitchen → View plans / Favourites / Compare plans**

Asha ka ₹700 mein 7 Lunch aur Kavya ka ₹600 mein 5 Lunch offer hai. Dono ko compare karne par ₹100 aur ₹120 per included lunch padte hain. Expiry, delivery days aur skip rules bhi padhein.

| Test ID | Option | Kya karein | Kya dikhna chahiye |
|---|---|---|---|
| M3.01 | **Store ka header** | Kitchen card → View plans kholein. Cover, logo, photos, cuisines, description aur Hours jahan available hon dekhein. | Sahi kitchen aur locality milegi. Demo kitchen, Delivers to, Outside delivery area ya paused state ka label padhein. |
| M3.02 | **Share** | Share dabayein. Share sheet cancel karein ya copied link doosre test browser mein kholein. | Public store ka link milega. Device ke hisaab se native share ya Link copied aa sakta hai. Private billing access share nahi hoga. |
| M3.03 | **Subscription plans** | View plans / Choose a plan se plan cards tak jayein. Price, validity, food, slot, delivery days aur available credits compare karein. | Listed eligible plans hi purchase request ke liye milenge. Paused state mein Subscribe now aage nahi badhega. |
| M3.04 | **Weekly menu** | Mon–Sun ke published slots aur dishes dekhein. Delivery areas, Payment options, Meal policies aur Frequently asked questions padhein. | Sirf owner ka approved public content dikhega. Customer Home ka aaj ka special is public weekly menu se alag ho sakta hai. |
| M3.05 | **Reviews** | Verified delivery reviews section jahan ho, rating aur review count dekhein. | Approved delivery-linked reviews hone par hi dikhne chahiye. Yahan review likhne ka public form assume na karein. |
| M3.06 | **Heart / Favourites** | Guest se heart chunein. Customer se Log in to continue ya Create customer account karein. Favourites kholkar Remove bhi karein. | Saved kitchen customer list mein milegi. Remove se list se hategi. Existing connection ya subscription cancel nahi hoga. |
| M3.07 | **Compare** | Alag plans par Compare chunein. Compare count dekhein. Teesre ke baad chautha try karein. | Is browser mein adhiktam 3 plans. Limit reached par ek remove karein. Login favourites aur browser compare alag lists hain. |
| M3.08 | **Review plan** | /compare mein price, usage based ya ongoing, Skip, Pause aur Renewal compare karein. Review plan phir Remove try karein. | Selected store ka plan khulega. Plan unavailable ho to purana comparison remove karke naya chunein. |

> **Yaad rakhein**  Agar 7 mein se 2 Lunch expire ho gaye to ₹700 ÷ 5 = ₹140 per eaten lunch. Isliye sirf total price ke saath actual use bhi compare karein.

<a id="m4"></a>

## M4 · Join vendor ya Subscribe now

**Customer → public store → Request details**

Sirf kitchen se connect hona hai to Join vendor. Particular meal plan chahiye to Subscribe now. Public form par paisa nahi katta. Vendor request review karta hai.

| Test ID | Option | Kya karein | Kya dikhna chahiye |
|---|---|---|---|
| M4.01 | **Join vendor** | Customer se Join vendor kholein. Profile share karne ka message padhein. Request connection confirm karein. | Sirf connection request jayegi. Pending ya already connected state mein wahi link dobara nahi banana chahiye. |
| M4.02 | **Subscribe now** | ₹700 plan par Subscribe now karein. Guest hain to same tab mein customer login ya registration poora karein. | Same tab mein lagbhag 30 minute tak chosen plan ya action resume ho sakta hai. Vendor-only login se customer account chahiye hoga. |
| M4.03 | **Area** | Asha ki served locality chunein. Allowed area aur outside delivery area dono test karein. | Served area ke andar hi continue karein. Store paused ya offer no longer listed ho to nayi request rukni chahiye. |
| M4.04 | **Address** | Saved address se Office chunein ya Enter another address → Delivery address mein test flat, street aur locality dein. | Final address chosen area mein hona chahiye. Approved subscription ki delivery ke liye isi confirmed address ko compare karein. |
| M4.05 | **Start date aur method** | Future Start date chunein. Payment method mein kitchen ke allowed options mein se Cash ya UPI chunein. | Date aur chosen method summary mein verify karein. Method selection bank payment process nahi karta. |
| M4.06 | **Delivery days** | Offered weekdays mein Mon–Fri chunein. Saare days hata kar submit try karein. | Kam se kam ek available day zaroori hai. Quoted price selected days ke liye hai. Din kam karne se automatic discount assume na karein. |
| M4.07 | **Confirm** | Address, price aur policies ka confirmation checkbox pehle khaali rakhein. Phir tick karke Submit subscription request karein. | Confirmation ke bina submit rukega. Valid submission par Request submitted. Zaroorat ho to saath mein pending connection bhi banega. |
| M4.08 | **Go to My plans** | Close request ya Go to My plans chunein. Subscription requests mein plan, Starts aur status dekhein. | Vendor ke decision tak Pending. Connection approve hona aur subscription approve hona do alag checks hain. |

> **Yaad rakhein**  Galat price, address ya date par request band karke pehle details sahi karein. UPI, Card ya Bank transfer ka label automatic payment ya gateway confirmation nahi hai.

<a id="m5"></a>

## M5 · Apni kitchen public kaise karein?

**Vendor owner → Marketplace → Public storefront**

Private CRM setup ke baad bhi public listing alag se publish hoti hai. Testing mein pehle Preview use karein. Public Publish sirf approved business details aur permission ke saath karein.

| Test ID | Option | Kya karein | Kya dikhna chahiye |
|---|---|---|---|
| M5.01 | **Store identity** | Store name “Asha Tiffins”, Public URL slug “asha-tiffins-vesu”, Cuisines “Gujarati, North Indian”, Operating hours aur Description bharein. | Preview mein saaf public naam aur details hon. Slug address ka hissa hai. Private customer info ya vendor code description mein na daalein. |
| M5.02 | **Photos** | Store logo, Cover banner aur Photo gallery mein apni PNG, JPEG ya WebP file 3 MiB se chhoti chunein. Remove bhi try karein. | Gallery mein 6 tak photos. Sirf upload se visitor ko photo nahi dikhti. Publish ke baad store dobara dekhein. |
| M5.03 | **Kitchen locality** | Delivery coverage mein Vesu chunein. Latitude aur Longitude check karein. Use kitchen location ya accurate manual coordinates use karein. | Permission na mile to manual entry kar sakte hain. Latitude -90 se 90, longitude -180 se 180 ke beech rakhein. |
| M5.04 | **Delivery radius** | Radius 5 km dein. Served areas mein nearby allowed area chunein. Bahar ka area bhi try karein. | Range 0.1–200 km. Service ke liye area select bhi ho aur radius mein bhi aaye. Distance locality ke centre se estimate hai. |
| M5.05 | **Public plans** | Create a meal plan se P4 banayein. Eligible plan tick karein. Public product name “Daily veg lunch” likhein. | Selected plan ka price aur slots preview mein check karein. Edited plan ko dobara approve karein. Disabled plans hide ho sakte hain. |
| M5.06 | **Show menu entries** | Set up a weekly menu se P9 banayein. Public ke liye Monday Lunch aur Friday Dinner chunein. | Sirf approved weekly entries public hain. Menu badalne par listing bhi update aur republish karein. |
| M5.07 | **Payment & policies** | Cash, UPI, Bank transfer, Card mein accepted methods chunein. Skip, pause aur renewal ke rules simple shabdon mein likhein. | Customer ko chosen methods aur descriptions dikhenge. Actual operational cutoff Meal policies mein hi badlega. |
| M5.08 | **FAQ / Preview** | + Add FAQ → Question “Sunday lunch?” aur Answer “Haan, 12 baje”. Remove FAQ, Preview aur Close preview try karein. | Customer preview mein dishes, photos, prices, areas aur text check karein. Plan, service area aur payment method required hain. |

> **Yaad rakhein**  Publish aur new requests ke controls M6 mein hain. Test customer ka naam, photo, phone, real flat number ya private link public content mein na rakhein.

<a id="m6"></a>

## M6 · Publish aur public plan requests

**Vendor → Marketplace → Public storefront / Subscription requests**

Owner listing ko publish karta hai. Owner ya manager incoming plan requests par decision le sakte hain. Dono ka test alag users ke saath karein agar roles available hain.

| Test ID | Option | Kya karein | Kya dikhna chahiye |
|---|---|---|---|
| M6.01 | **Publish storefront** | Preview verify karein. I approve the displayed profile… checkbox tick karke Publish storefront sirf test environment mein karein. | Published status aur View store link milna chahiye. Signed-out browser mein listed area, photos aur plans verify karein. |
| M6.02 | **Accept new connections…** | Accept new connections and subscription requests off karke publish karein. Phir on karke dobara publish karein. | Off par listing visible reh sakti hai lekin requests paused hongi. Existing subscription aur private CRM invitation alag chalte hain. |
| M6.03 | **Review join request first** | M4 ka naya unlinked customer request bheje. Subscription requests mein Review join request first chunein. | Join requests par customer identity aur CRM match verify karke approve karein. Phir Marketplace mein pending plan dobara dekhein. |
| M6.04 | **Approve subscription** | Naam, plan, price, delivery days, address aur start check karein. Approve subscription dabayein. | Ek subscription create hogi. Customer My plans aur vendor Subscriptions mein verify karein. Minimum advance rule ho to S7 ka step bhi lagega. |
| M6.05 | **Decline** | Doosri test request Decline karein. Customer se Subscription requests dobara kholein. | Declined request par subscription ya charge nahi banega. Sahi offer ke liye nayi request bhej sakte hain. |
| M6.06 | **Terms badal gaye** | Pending request ke beech published price, slots ya version badlein. Past start date wala case bhi check karein. | Purani terms par approval block hona chahiye. Decline ke baad customer current details review karke fresh request bheje. |
| M6.07 | **Link reject** | Alag test customer ka outstanding connection Reject karein ya test link disconnect karein. | Us connection se judi pending marketplace requests band honi chahiye. Pehle se active service ke liye alag cancellation check karein. |
| M6.08 | **Unpublish** | Test listing mein Unpublish karein. Purana public URL aur CRM dono kholein. Suspended status aaye to owner controls dekhein. | Listing aur photos private ho jayengi. Settings aur purani subscriptions rahengi. Suspended storefront mein publishing locked hai. |

> **Yaad rakhein**  Connection approve karte waqt hi customer ko sahi purane record se link karein. Public request approval ke baad same subscription ko manually dobara assign na karein.

<a id="m7"></a>

## M7 · Help, public links aur privacy

**Public header → Menu / Profile menu • Footer → Services, About, Blog, Contact**

In checks ko desktop aur phone dono par karein. Pehle logged out, phir customer aur vendor se kholein. Login ke hisaab se menu options badlenge.

| Test ID | Option | Kya karein | Kya dikhna chahiye |
|---|---|---|---|
| M7.01 | **Menu** | Open menu ya profile icon se Log in, Sign up, My account, My plans, Favourites, Compare plans, Sessions aur Sign out dekhein. | Signed-in role ke hisaab se Profile & preferences, Vendor dashboard ya Finish setup mil sakta hai. |
| M7.02 | **About / FAQs** | /about, Home → How it works aur FAQs kholein. Area unavailable aur extra vendor wale questions try karein. | User ko next action ki information milni chahiye. Real plan ke skip controls customer Home mein hain. |
| M7.03 | **Blog** | /blog se /blog/choosing-a-tiffin-plan kholein. Explore tiffin services link chunein. | Weekly vs monthly value, delivery timing aur expiry samajhkar kitchen listing par ja sakte hain. |
| M7.04 | **Become a vendor** | /become-a-vendor ko guest, incomplete vendor, active vendor aur customer ke saath dekhein. | Register your business, Continue setup ya Vendor dashboard milega. Customer ko alag vendor signup ki guidance mil sakti hai. |
| M7.05 | **Contact** | /contact par meal ya payment help, My plans, password recovery aur platform email jahan available ho dekhein. | Kitchen issue ke liye selected vendor ka Support use karein. Login issue ke liye account help. Recovery ke liye email setup zaroori hai. |
| M7.06 | **Campaign pages** | /campaign/weekly-lunch par Find weekly lunch plans aur /campaign/kitchen-partners par Become a vendor kholein. | Pehla meal discovery aur doosra vendor page tak le jayega. Ye entry pages hain. Alag subscription automatically nahi banti. |
| M7.07 | **Cookie preferences** | Agar optional marketing configured hai to footer mein Cookie preferences → Decline, Allow tracking aur Close dekhein. | Choice baad mein badal sakte hain. Privacy signal se optional tracking off ho sakti hai. Setup off ho to banner ya control missing hona normal hai. |
| M7.08 | **Page error** | Kisi invalid public path par 404 ka Explore services dekhein. Temporary network error mein Try again dabayein. | User valid page par laut sake. Purani unpublished kitchen ke liye current link verify karein. |

> **Yaad rakhein**  Meal issue ke liye app ka private Support thread use karein. Platform email mein kabhi password, handover code ya poore payment credentials na bhejein.

<a id="x1"></a>

## X1 · Kis request ko kahaan dekhein?

**Customer ka action → vendor ka inbox → final result**

Ye sabse chhota reference hai. Left mein customer ka action, beech mein vendor ka agla step aur right mein result hai. Check karne se pehle dono taraf sahi kitchen aur plan chunein.

| Test ID | Option | Kya karein | Kya dikhna chahiye |
|---|---|---|---|
| X1.01 | **Code / QR / Join vendor** | Join requests → matching profile verify → Link and approve ya Add and approve. | Customer My vendors mein Approved. Sirf connection banta hai. V7 dekhein. |
| X1.02 | **Subscribe now** | Marketplace → Subscription requests. Pehle link pending ho to Join requests. Phir Approve subscription ya Decline. | My plans mein status aur Subscriptions mein nayi entry. Public request ka test M4 aur M6 mein hai. |
| X1.03 | **Request activation / renewal** | Support → request ka price aur dates check → Approved ya Rejected. | Customer Home mein plan ya Next term from verify karein. C3 aur S8 dekhein. |
| X1.04 | **Address / food / cancellation** | Support → requested value check → response aur decision dein. | Sahi vendor ka address, sahi subscription ki preference ya stopped service check karein. C3–C5 dekhein. |
| X1.05 | **Skip meal** | Normal valid skip ke liye alag approve queue nahi hai. Vendor subscription → Upcoming schedule dekhein. | SKIPPED, used credits unchanged. Cutoff ya override ke liye S3 dekhein. |
| X1.06 | **Vacation / Extra meal** | Meal requests mein Vacations & leave ya Extra meal requests chunein. Approval mode mein decision dein. | Requests & holidays aur planned quantities verify karein. Automatic leave ko pending list mein na dhoondhein. S4–S5 dekhein. |
| X1.07 | **Report payment** | Subscription account → Payments → bank se mila kar Verify receipt ya Reject karein. | Receipt aur due amount check karein. Ussi payment ke liye Record payment dobara na karein. B4 dekhein. |
| X1.08 | **Report issue** | Support → Open → response, In progress ya Resolved. Refund ki zaroorat ho to Billing alag kholein. | Customer thread mein jawab aur decision. Paise aur credits ka effect alag se verify karein. C5 aur B5 dekhein. |

> **Yaad rakhein**  Example bug report “S5.02 • Customer • kal Lunch • pehle 3, naya total 2 • approval ke baad expected 2, actual 5 • mobile Chrome”. Private details hata kar hi share karein.

<a id="x2"></a>

## X2 · Testing poori kaise karein?

**Final checks → phone, desktop aur do alag test kitchens**

Har test ko Pass tabhi mark karein jab result khud dekha ho. Galat result Fail hai. Data, permission ya setup na hone par Blocked likhein. Adhoore checks Not tested hi rakhein.

| Test ID | Option | Kya karein | Kya dikhna chahiye |
|---|---|---|---|
| X2.01 | **Pehla full test** | A1 → V7 → P4 → S1 → D2 → B3 → C2 ka ek hi Riya record se walkthrough karein. A1 ke steps repeat karke duplicates na banayein. | ₹700 charge, ₹200 paid, ₹500 due, 7 mein se 1 delivered aur 6 remaining. Vendor aur customer dono se milayein. |
| X2.02 | **Purana customer** | V5 mein 30 meals, 15 used, ₹3,000 plan, ₹2,000 pehle paid. Schedule set karke ek nayi eligible delivery karein. | Import ke turant baad 15 remaining, ₹1,000 due. Nayi prepaid delivery ke baad 14 remaining, same due. Purana charge repeat nahi hona chahiye. |
| X2.03 | **Access** | Riya ka doosra test vendor jodein. Pehle vendor se aayi private history ko doosre vendor ke normal workspace se dhoondhein. | Doosre vendor ko pehle vendor ka khata, proof ya support messages nahi milne chahiye. Aisa ho to test rok kar issue report karein. |
| X2.04 | **Mobile** | Chhoti screen par menu, forms, date pickers, filters, QR photo, calendar, Save aur Close try karein. | Fields aur submit button tak scroll se pahunch sakein. Keyboard band karne par entered data rehna chahiye. |
| X2.05 | **Button nahi hai** | Role, selected vendor, connection, plan status, approval, payment, schedule, date, cutoff aur feature setting check karein. | Sahi condition milne par option dikhega. Setup pending ho to Blocked ke notes mein exact reason likhein. |
| X2.06 | **Slow page** | Loading poori hone dein. Network aur login verify karein. Payment ya delivery submit ke baad error par pehle history refresh karein. | Record save ho gaya ho to dobara submit na karein. Offline queue ho to pehle D4 check karein. |
| X2.07 | **Checklist ka use** | HTML file kholkar test ID search karein. Status chunein aur actual result likhein. Export se backup rakhein. Doosre browser mein Import use karein. | Progress is browser mein save ho sakti hai. Private mode ya storage clear karne par local progress ja sakti hai. Backup zaroor rakhein. |
| X2.08 | **Review** | Fail ya Blocked filter laga kar ek-ek ID ke saath role, device, action, expected aur actual note karein. | Fix ke baad wahi case retest karein. Review copy se sensitive details hataayein. Live testing mein koi asli transaction na karein. |

> **Yaad rakhein**  Ye frontend se banayi hui test guide hai. Sample amounts aur expected results practice ke liye hain. Checklist mein abhi kisi feature ko pehle se Pass nahi maana gaya hai.
