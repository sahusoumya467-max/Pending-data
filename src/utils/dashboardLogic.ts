/**
 * Dashboard & Welcome Logic Pure Functions
 * Supporting Time-of-Day Nature Images & Heartfelt Shayaris
 */

export const MASTER_PASSWORDS = ["Credit@123", "Soumya@123"];

export const VALID_BRANCHES = [
    "Odagaon", "Godipada", "Digapahandi", "Aska", "Buguda", "Gania", 
    "Chhatrapur", "Indanpur", "Nayagarh", "Hinjilicut", "Surada", 
    "Khalikote", "Jagannathprasad", "Bhanjanagar", "Nayagarh Urban", 
    "kodala", "Khandapada2", "Berhampur-OD", "Jagannath Vihar", 
    "Kantilo", "Patrapur", "Purushottampur", "Polasara", "Krushnaprasad", 
    "Sheragada", "Daspalla", "Digapahandi2", "Chikiti", "Sorada2", "Beguniapada"
].map(b => b.toLowerCase());

export function authenticateUser(passwordInput: string): { success: boolean; user: string | null } {
    const trimmed = passwordInput.trim();
    if (MASTER_PASSWORDS.includes(trimmed)) {
        return { success: true, user: 'MASTER' };
    }
    const lower = trimmed.toLowerCase();
    if (VALID_BRANCHES.includes(lower)) {
        const branchName = trimmed.charAt(0).toUpperCase() + trimmed.slice(1).toLowerCase();
        return { success: true, user: branchName };
    }
    return { success: false, user: null };
}

export type TimeOfDay = 'morning' | 'afternoon' | 'evening' | 'night';

export function getTimeOfDay(hour: number): TimeOfDay {
    if (hour >= 5 && hour < 12) return 'morning';
    if (hour >= 12 && hour < 17) return 'afternoon';
    if (hour >= 17 && hour < 21) return 'evening';
    return 'night';
}

export interface WelcomeContentItem {
    badge: string;
    badgeIcon: string;
    greeting: string;
    icon: string;
    images: string[];
    shayaris: string[];
}

export const TIMING_WISE_CONTENT: Record<TimeOfDay, WelcomeContentItem> = {
    morning: {
        badge: "Good Morning Inspiration",
        badgeIcon: "fa-solid fa-cloud-sun",
        greeting: "Good Morning & Welcome to Credit",
        icon: "fa-solid fa-sun",
        images: [
            "https://images.unsplash.com/photo-1470252649378-9c29740c9fa8?w=800&q=80", // Sun rising over misty trees
            "https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?w=800&q=80", // Mountain dawn glow
            "https://images.unsplash.com/photo-1500382017468-9049fed747ef?w=800&q=80", // Golden morning meadow
            "https://images.unsplash.com/photo-1433086966358-54859d0ed716?w=800&q=80", // Morning lush waterfall
            "https://images.unsplash.com/photo-1472214103451-9374bd1c798e?w=800&q=80", // Sunrise over green hills
            "https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=800&q=80"  // Serene morning lake
        ],
        shayaris: [
            "सूरज की पहली किरण खुशी दे आपको,<br>दूसरी किरण प्यारी सी हंसी दे आपको,<br>तीसरी किरण अच्छा स्वास्थ्य और तरक्की दे आपको।<br><strong>Suprabhat & Welcome to Credit!</strong> ☀️",
            "A new morning brings new strength and endless possibilities.<br>Har subah ek nayi shuruaat hoti hai nayi umeedon ke saath.<br>May your day be filled with vibrant health, peace, and great achievements.<br><strong>Good Morning & Welcome to Credit!</strong> 🌸",
            "खिलते फूल जैसे महके जीवन तुम्हारा,<br>मुस्कुराता रहे हर पल और हर दिन तुम्हारा।<br>Tarakki ke naye aasmaan chuwo har kadam pe.<br><strong>Suprabhat & Welcome to Credit!</strong> 🌿",
            "Subah ki sunehri dhoop aapke jeevan mein nayi umang bhar de,<br>Har mushkil aasan ho aur har sapna sakaar ho jaye.<br>Wishing you boundless energy, joy, and grand success today!<br><strong>Good Morning & Welcome to Credit!</strong> 🌄",
            "वक्त और हालात चाहे जैसे भी हों,<br>मेहनत और नेक इरादों से हर मंजिल आसान हो जाती है।<br>Aapka har pal mangalmay aur kamyabi se bhara ho.<br><strong>Suprabhat & Welcome to Credit!</strong> ✨",
            "Every sunrise is an invitation to brighten someone's day.<br>Jeevan ek nayi subah hai, ise khul kar jiyo aur har lamha muskurate raho.<br>Wishing you a joyful, healthy, and highly productive day ahead!<br><strong>Good Morning & Welcome to Credit!</strong> 🌞",
            "रोशन हो आपका हर दिन, खुशियों से भरा हो हर पल,<br>सफलता चूमे आपके कदम आज, हमेशा और कल।<br><strong>Suprabhat & Welcome to Credit!</strong> 🌷"
        ]
    },
    afternoon: {
        badge: "Good Afternoon Energy",
        badgeIcon: "fa-solid fa-sun",
        greeting: "Good Afternoon & Welcome to Credit",
        icon: "fa-solid fa-sun",
        images: [
            "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=800&q=80", // Sunlit tropical ocean & nature
            "https://images.unsplash.com/photo-1426604966848-d7adac402bff?w=800&q=80", // Sunlit mountain valley
            "https://images.unsplash.com/photo-1448375240586-882707db888b?w=800&q=80", // Sunbeams through dense canopy
            "https://images.unsplash.com/photo-1501854140801-50d01698950b?w=800&q=80", // Bright aerial nature hills
            "https://images.unsplash.com/photo-1519681393784-d120267933ba?w=800&q=80", // Crisp mountain wilderness
            "https://images.unsplash.com/photo-1473448912268-2022ce9509d8?w=800&q=80"  // Sunlit forest trail
        ],
        shayaris: [
            "दोपहर की धूप सिखाती है कि चमकने के लिए तपना पड़ता है,<br>हौसलों से भरी उड़ान भरने के लिए लगातार चलना पड़ता है।<br>May your afternoon be productive, energetic, and triumphant!<br><strong>Good Afternoon & Welcome to Credit!</strong> ☀️",
            "Stay focused, stay positive, and keep moving forward.<br>Aadhi manzil tay ho chuki hai, baaki safar bhi khushnuma hoga.<br>Wishing you vibrant energy, good health, and fulfilling success today.<br><strong>Shubh Dopahar & Welcome to Credit!</strong> 🌿",
            "मेहनत की धूप में जो पसीना बहाते हैं,<br>वही इतिहास के पन्नों पर अपना नाम चमकाते हैं।<br>Keep your spirits high and make every hour count!<br><strong>Good Afternoon & Welcome to Credit!</strong> 💫",
            "No matter how busy the day gets, take a deep breath and smile.<br>Khushiyaan unhe milti hain jo har lamhe ko umang se jeete hain.<br>May joy, peace, and accomplishment follow all your efforts this afternoon.<br><strong>Good Afternoon & Welcome to Credit!</strong> 🌸",
            "थकना मना है, रुकना मना है, मंजिलों को पाना ही अपना इरादा है,<br>हर चुनौती को पार करके सफलता की नई मिसाल बनाना है।<br>Have a fantastic, result-driven, and wonderful afternoon!<br><strong>Shubh Dopahar & Welcome to Credit!</strong> 🏆",
            "Midday energy brings new clarity and strength.<br>Aapki mehnat rang layegi aur har kaam asani se poora hoga.<br>Stay inspired, joyful, and healthy throughout the rest of your day!<br><strong>Good Afternoon & Welcome to Credit!</strong> ⚡"
        ]
    },
    evening: {
        badge: "Good Evening Serenity",
        badgeIcon: "fa-solid fa-cloud-moon",
        greeting: "Good Evening & Welcome to Credit",
        icon: "fa-solid fa-mountain-sun",
        images: [
            "https://images.unsplash.com/photo-1495616811223-4d98c6e9c869?w=800&q=80", // Golden sunset glow
            "https://images.unsplash.com/photo-1518495973542-4542c06a5843?w=800&q=80", // Sunset reflection over water
            "https://images.unsplash.com/photo-1509114397022-ed747cca3f65?w=800&q=80", // Warm twilight sky and hills
            "https://images.unsplash.com/photo-1534447677768-be436bb09401?w=800&q=80", // Sunset over nature landscape
            "https://images.unsplash.com/photo-1470770841072-f978cf4d019e?w=800&q=80", // Evening calm cabin in nature
            "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=800&q=80"  // Dusk coastal twilight
        ],
        shayaris: [
            "ढलती हुई शाम सुकून का संदेशा लाती है,<br>दिन भर की मेहनत के बाद चेहरों पर मुस्कान खिलाती है।<br>May your evening be peaceful, cheerful, and full of warmth.<br><strong>Shubh Sandhya & Welcome to Credit!</strong> 🌇",
            "Evenings are nature's reminder to celebrate today's efforts and smile.<br>Aapne jo mehnat ki hai, uska fal barkat aur khushi layega.<br>Wishing you relaxation, good health, and joyful moments with loved ones.<br><strong>Good Evening & Welcome to Credit!</strong> 🌆",
            "शाम की ठंडी हवाएं दिल को सुकून दे जाएं,<br>आज की हर चिंता भूलकर कल के लिए नई उम्मीद जगाएं।<br>Have a calm, refreshing, and blissful evening ahead!<br><strong>Shubh Sandhya & Welcome to Credit!</strong> 🍃",
            "As the golden sun sets, let gratitude fill your heart.<br>Har din ek seekh hai aur har shaam ek nayi umeed.<br>May your evening be blessed with peace, harmony, and happiness.<br><strong>Good Evening & Welcome to Credit!</strong> 🍁",
            "सूरज ढलने पर भी उम्मीदों की रोशनी कम न हो,<br>आपके जीवन में कभी खुशियों और कामयाबी का कोई गम न हो।<br>Wishing you a delightful, peaceful, and warm evening!<br><strong>Shubh Sandhya & Welcome to Credit!</strong> 🌟",
            "The sunset paints the sky with colors of peace and hope.<br>Aapka din chahe kaisa bhi gaya ho, shaam hamesha sukoon lati hai.<br>Enjoy every precious moment this evening with good cheer and smiles!<br><strong>Good Evening & Welcome to Credit!</strong> 🕊️"
        ]
    },
    night: {
        badge: "Good Night Peace",
        badgeIcon: "fa-solid fa-moon",
        greeting: "Good Night & Welcome to Credit",
        icon: "fa-solid fa-moon",
        images: [
            "https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=800&q=80", // Dark serene lake with stars
            "https://images.unsplash.com/photo-1519681393784-d120267933ba?w=800&q=80", // Night mountain with starry sky
            "https://images.unsplash.com/photo-1451187580459-43490279c0fa?w=800&q=80", // Deep cosmic night horizon
            "https://images.unsplash.com/photo-1538370965046-79c0d6907d47?w=800&q=80", // Quiet forest under night sky
            "https://images.unsplash.com/photo-1518709268805-4e9042af9f23?w=800&q=80", // Calm moonlit waters
            "https://images.unsplash.com/photo-1509198397868-475647b2a1e5?w=800&q=80"  // Night twilight landscape
        ],
        shayaris: [
            "तारों की चादर ओढ़ कर सो जाओ सुकून से,<br>कल की नई सुबह फिर सजेगी नए जुनून से।<br>May peaceful sleep recharge your soul for greater heights tomorrow.<br><strong>Shubh Ratri & Welcome to Credit!</strong> 🌙",
            "Leave today's worries behind, embrace peaceful dreams and deep rest.<br>Raat ki khamoshi aapko sukoon aur swasthya pradaan kare.<br>Wishing you serene rest, sweet dreams, and refreshed energy for tomorrow.<br><strong>Good Night & Welcome to Credit!</strong> ✨",
            "चांदनी रात आपके सपनों को सजाए,<br>आने वाला कल आपके जीवन में खुशियों की बहार लाए।<br>Rest well with deep gratitude and calm optimism in your heart.<br><strong>Shubh Ratri & Welcome to Credit!</strong> 🌌",
            "Sleep is the best meditation for mind and body.<br>Thakan ko alvida keh kar meethe sapno ki duniya mein kho jao.<br>May tonight bring healing, calm, and sweet rest to you.<br><strong>Good Night & Welcome to Credit!</strong> 😴",
            "सितारों की रोशनी आपको लोरी सुनाए,<br>हर नई सुबह आपके लिए अनगिनत खुशियां और तरक्की लेकर आए।<br>Rest peacefully knowing you did your best today.<br><strong>Shubh Ratri & Welcome to Credit!</strong> 🌠",
            "As the world rests under the moon's gentle glow, breathe in peace.<br>Khuda aapko tandurasti, khushiyaan aur hamesha kamyabi bakashe.<br>Wishing you a restful, tranquil night and a brilliant tomorrow!<br><strong>Good Night & Welcome to Credit!</strong> 🌃"
        ]
    }
};

/**
 * Returns dynamic content based on time of day and a random/rotational selector
 */
export function getTimedWelcomeContent(hour: number, previousIndex: number = -1): {
    timeOfDay: TimeOfDay;
    badge: string;
    badgeIcon: string;
    greeting: string;
    icon: string;
    image: string;
    shayari: string;
    index: number;
} {
    const timeOfDay = getTimeOfDay(hour);
    const category = TIMING_WISE_CONTENT[timeOfDay];
    
    // Pick an index different from previousIndex if multiple items exist
    const total = category.shayaris.length;
    let selectedIdx = Math.floor(Math.random() * total);
    if (total > 1 && selectedIdx === previousIndex) {
        selectedIdx = (selectedIdx + 1) % total;
    }
    
    const imageIdx = selectedIdx % category.images.length;
    
    return {
        timeOfDay,
        badge: category.badge,
        badgeIcon: category.badgeIcon,
        greeting: category.greeting,
        icon: category.icon,
        image: category.images[imageIdx],
        shayari: category.shayaris[selectedIdx],
        index: selectedIdx
    };
}

export function validateRating(rating: number): boolean {
    return Number.isInteger(rating) && rating >= 1 && rating <= 5;
}

export function getRatingLabel(rating: number): string {
    switch (rating) {
        case 5: return '⭐⭐⭐⭐⭐ Outstanding / बहुत बढ़िया!';
        case 4: return '⭐⭐⭐⭐ Very Good / बहुत अच्छा!';
        case 3: return '⭐⭐⭐ Good / अच्छा!';
        case 2: return '⭐⭐ Fair / ठीक-ठाक!';
        case 1: return '⭐ Needs Improvement / सुधार चाहिए';
        default: return 'Select your rating (1 to 5 stars)';
    }
}

export function calculateAverageRating(ratings: number[]): { average: number; count: number } {
    if (!ratings || ratings.length === 0) {
        return { average: 5.0, count: 1 };
    }
    const sum = ratings.reduce((acc, curr) => acc + curr, 0);
    const avg = Math.round((sum / ratings.length) * 10) / 10;
    return { average: avg, count: ratings.length };
}

export interface ClientDetailData {
    loanId: string;
    memberName: string;
    groupName: string;
    subCategory: string;
    cmRemarks: string;
}

export function formatClientModalDetails(
    loanId?: string,
    memberName?: string,
    groupName?: string,
    subCategory?: string,
    cmRemarks?: string
): ClientDetailData {
    return {
        loanId: (loanId || '-').trim(),
        memberName: (memberName || '-').trim(),
        groupName: (groupName || '-').trim(),
        subCategory: (subCategory && subCategory.trim()) ? subCategory.trim() : 'None / Not Specified',
        cmRemarks: (cmRemarks && cmRemarks.trim()) ? cmRemarks.trim() : 'No remarks recorded'
    };
}

export interface FestivalOccasionInfo {
    isFestival: boolean;
    occasionName: string;
    occasionHindi: string;
    formattedDate: string;
    wishTitle: string;
    wishMessage: string;
    wishHindi: string;
    symbol: string;
    themeColor: string;
    bgGradient: string;
    hasLightsSky: boolean;
    hasBalloons: boolean;
}

export function getFestivalAndOccasionInfo(targetDate: Date = new Date()): FestivalOccasionInfo {
    const month = targetDate.getMonth() + 1; // 1-12
    const day = targetDate.getDate(); // 1-31
    const year = targetDate.getFullYear();

    const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const monthNames = [
        'January', 'February', 'March', 'April', 'May', 'June',
        'July', 'August', 'September', 'October', 'November', 'December'
    ];
    
    const dayName = dayNames[targetDate.getDay()];
    const monthName = monthNames[targetDate.getMonth()];
    const formattedDate = `${dayName}, ${day} ${monthName} ${year}`;

    // 1. Diwali & Dhanteras (Late October / Nov 1-2)
    if ((month === 10 && day >= 29) || (month === 11 && day <= 2)) {
        return {
            isFestival: true,
            occasionName: "Shubh Deepavali & Dhanteras Mahotsav",
            occasionHindi: "दीपावली व धनतेरस महापर्व की हार्दिक शुभकामनाएं",
            formattedDate,
            wishTitle: "✨ Shubh Deepavali & Festive Lights Celebration ✨",
            wishMessage: "May the celestial golden lights of Deepavali illuminate your path with infinite wealth, vibrant health, supreme peace, and joyful achievements for you and your family!",
            wishHindi: "सुख, समृद्धि, शांति और उत्तम स्वास्थ्य के मंगल दीप आपके जीवन को सदैव जगमगाते रहें। दीपावली महापर्व की अनंत शुभकामनाएं!",
            symbol: "🪔",
            themeColor: "#f59e0b",
            bgGradient: "linear-gradient(135deg, #1e1b4b 0%, #311042 50%, #1e1b4b 100%)",
            hasLightsSky: true,
            hasBalloons: true
        };
    }

    // 2. Chhath Puja (November 6-8)
    if (month === 11 && day >= 6 && day <= 8) {
        return {
            isFestival: true,
            occasionName: "Shubh Chhath Puja Mahaparv",
            occasionHindi: "छठ पूजा महापर्व की हार्दिक शुभकामनाएं",
            formattedDate,
            wishTitle: "🌅 Shubh Chhath Puja Blessings 🌅",
            wishMessage: "May Lord Surya and Chhathi Maiya shower divine radiance, good health, longevity, and boundless prosperity upon you and your loved ones!",
            wishHindi: "सूर्यदेव और छठी मइया की असीम कृपा से आपका जीवन सदैव निरोगी, समृद्ध और खुशहाल रहे।",
            symbol: "☀️",
            themeColor: "#ea580c",
            bgGradient: "linear-gradient(135deg, #431407 0%, #7c2d12 50%, #1e1b4b 100%)",
            hasLightsSky: true,
            hasBalloons: true
        };
    }

    // 3. New Year (Dec 31 & Jan 1)
    if ((month === 12 && day === 31) || (month === 1 && day === 1)) {
        return {
            isFestival: true,
            occasionName: `Happy New Year ${month === 12 ? year + 1 : year}`,
            occasionHindi: "नव वर्ष की हार्दिक शुभकामनाएं",
            formattedDate,
            wishTitle: `🎉 Happy New Year ${month === 12 ? year + 1 : year} Celebration 🎉`,
            wishMessage: `Wishing you and your family 365 days of good health, magnificent milestones, joy, and grand success in ${month === 12 ? year + 1 : year}!`,
            wishHindi: "यह नया साल आपके जीवन में नई उम्मीदें, अपार खुशियां, उत्तम स्वास्थ्य और सफलता के नए कीर्तिमान लेकर आए।",
            symbol: "🎊",
            themeColor: "#ec4899",
            bgGradient: "linear-gradient(135deg, #1e1b4b 0%, #172554 50%, #3b0764 100%)",
            hasLightsSky: true,
            hasBalloons: true
        };
    }

    // 4. Makar Sankranti / Pongal / Lohri (Jan 13 - 15)
    if (month === 1 && day >= 13 && day <= 15) {
        return {
            isFestival: true,
            occasionName: "Happy Makar Sankranti & Pongal",
            occasionHindi: "मकर संक्रांति व पोंगल की हार्दिक शुभकामनाएं",
            formattedDate,
            wishTitle: "🪁 Makar Sankranti & Pongal Festive Joy 🪁",
            wishMessage: "May the golden rays of the Uttarayan sun bless your days with sweet harvested happiness, warmth, and soaring success!",
            wishHindi: "तिल-गुड़ की मिठास और पतंगों की उड़ान आपके जीवन में सुख, शांति और समृद्धि की नई ऊंचाई लाए।",
            symbol: "🪁",
            themeColor: "#f59e0b",
            bgGradient: "linear-gradient(135deg, #1c1917 0%, #451a03 50%, #1e1b4b 100%)",
            hasLightsSky: true,
            hasBalloons: true
        };
    }

    // 5. Republic Day (Jan 26)
    if (month === 1 && day === 26) {
        return {
            isFestival: true,
            occasionName: "Happy Republic Day of India",
            occasionHindi: "गणतंत्र दिवस की हार्दिक शुभकामनाएं",
            formattedDate,
            wishTitle: "🇮🇳 Proud Republic Day Greetings 🇮🇳",
            wishMessage: "Saluting the glorious constitution, rich heritage, and sovereign spirit of our nation. Wishing you a proud and inspired Republic Day!",
            wishHindi: "संविधान और संप्रभुता के पावन पर्व पर देश के अमर बलिदानियों को नमन। जय हिन्द, जय भारत!",
            symbol: "🇮🇳",
            themeColor: "#0284c7",
            bgGradient: "linear-gradient(135deg, #082f49 0%, #1e1b4b 50%, #064e3b 100%)",
            hasLightsSky: true,
            hasBalloons: true
        };
    }

    // 6. Maha Shivratri (Feb 26)
    if (month === 2 && day === 26) {
        return {
            isFestival: true,
            occasionName: "Har Har Mahadev - Shubh Maha Shivratri",
            occasionHindi: "महाशिवरात्रि महापर्व की हार्दिक शुभकामनाएं",
            formattedDate,
            wishTitle: "🔱 Shubh Maha Shivratri Blessings 🔱",
            wishMessage: "May Lord Shiva bestow divine wisdom, profound peace, unwavering strength, and everlasting auspiciousness upon your journey!",
            wishHindi: "देवों के देव महादेव का आशीर्वाद आपके परिवार पर सदैव बना रहे। हर हर महादेव!",
            symbol: "🔱",
            themeColor: "#8b5cf6",
            bgGradient: "linear-gradient(135deg, #1e1b4b 0%, #2e1065 50%, #0f172a 100%)",
            hasLightsSky: true,
            hasBalloons: true
        };
    }

    // 7. Holi & Dola Purnima (March 24-26)
    if (month === 3 && day >= 24 && day <= 26) {
        return {
            isFestival: true,
            occasionName: "Happy Holi & Dola Purnima",
            occasionHindi: "होली व डोल पूर्णिमा की हार्दिक शुभकामनाएं",
            formattedDate,
            wishTitle: "🎨 Vibrant Holi Celebration & Colors of Joy 🎨",
            wishMessage: "May your life be painted with dazzling colors of joy, sweet affection, harmony, and grand prosperity this Holi!",
            wishHindi: "रंगों का यह पावन उत्सव आपके जीवन में प्रेम, आनंद, उत्साह और खुशहाली के अनगिनत रंग भर दे।",
            symbol: "🎨",
            themeColor: "#ec4899",
            bgGradient: "linear-gradient(135deg, #3b0764 0%, #701a75 50%, #1e1b4b 100%)",
            hasLightsSky: true,
            hasBalloons: true
        };
    }

    // 8. Odia New Year (Maha Vishuva / Pana Sankranti) & Baisakhi (April 13 - 14)
    if (month === 4 && (day === 13 || day === 14)) {
        return {
            isFestival: true,
            occasionName: "Maha Vishuva Pana Sankranti & Odia New Year",
            occasionHindi: "महाविषुव संक्रांति, उड़िया नववर्ष व बैसाखी की शुभकामनाएं",
            formattedDate,
            wishTitle: "🌿 Subha Maha Vishuva Pana Sankranti 🌿",
            wishMessage: "ମହାବିଷୁବ ସଂକ୍ରାନ୍ତି ଓ ଓଡ଼ିଆ ନବବର୍ଷର ଅନେକ ଅନେକ ଶୁଭେଚ୍ଛା! May the refreshing Pana and divine grace bring peace, good health, and sweet prosperity to your life.",
            wishHindi: "महाविषुव संक्रांति और नववर्ष आपके जीवन में अमृतमयी ऊर्जा, सुख और अपार समृद्धि लेकर आए।",
            symbol: "🏺",
            themeColor: "#10b981",
            bgGradient: "linear-gradient(135deg, #064e3b 0%, #065f46 50%, #1e1b4b 100%)",
            hasLightsSky: true,
            hasBalloons: true
        };
    }

    // 9. Rath Yatra (July 7-15)
    if (month === 7 && day >= 7 && day <= 15) {
        return {
            isFestival: true,
            occasionName: "Jai Jagannath - Holy Rath Yatra Mahotsav",
            occasionHindi: "पवित्र रथयात्रा महोत्सव की हार्दिक शुभकामनाएं",
            formattedDate,
            wishTitle: "🚩 Jai Jagannath - Grand Rath Yatra Blessings 🚩",
            wishMessage: "ଜୟ ଜଗନ୍ନାଥ! May Mahaprabhu Jagannath, Balabhadra, and Devi Subhadra bless your home with divine grace, good health, and everlasting happiness.",
            wishHindi: "महाप्रभु जगन्नाथ जी की कृपा से आपके जीवन का रथ सुख, शांति, भक्ति और सफलता की ओर अग्रसर रहे।",
            symbol: "🚩",
            themeColor: "#ea580c",
            bgGradient: "linear-gradient(135deg, #451a03 0%, #7c2d12 50%, #1e1b4b 100%)",
            hasLightsSky: true,
            hasBalloons: true
        };
    }

    // 10. Independence Day (August 15)
    if (month === 8 && day === 15) {
        return {
            isFestival: true,
            occasionName: "Happy Independence Day of India",
            occasionHindi: "स्वतंत्रता दिवस की हार्दिक शुभकामनाएं",
            formattedDate,
            wishTitle: "🇮🇳 Happy Independence Day 🇮🇳",
            wishMessage: "Saluting the valor of our freedom heroes and celebrating 79 years of independence, unity, and growth. Vande Mataram!",
            wishHindi: "आजादी के पावन पर्व पर सभी देशवासियों को हार्दिक शुभकामनाएं। विजयी विश्व तिरंगा प्यारा, झंडा ऊंचा रहे हमारा!",
            symbol: "🇮🇳",
            themeColor: "#0284c7",
            bgGradient: "linear-gradient(135deg, #082f49 0%, #1e1b4b 50%, #064e3b 100%)",
            hasLightsSky: true,
            hasBalloons: true
        };
    }

    // 11. Raksha Bandhan (August 19)
    if (month === 8 && day === 19) {
        return {
            isFestival: true,
            occasionName: "Happy Raksha Bandhan",
            occasionHindi: "रक्षाबंधन पर्व की हार्दिक शुभकामनाएं",
            formattedDate,
            wishTitle: "🧵 Happy Raksha Bandhan Celebrations 🧵",
            wishMessage: "Celebrating the sacred bond of unconditional love, lifelong care, and protection. Wishing you a blessed and joyful Raksha Bandhan!",
            wishHindi: "स्नेह और विश्वास का पावन धागा आपके जीवन में सदा खुशियां और मधुर रिश्ते बनाए रखे।",
            symbol: "🧵",
            themeColor: "#ec4899",
            bgGradient: "linear-gradient(135deg, #1e1b4b 0%, #4c0519 50%, #1e1b4b 100%)",
            hasLightsSky: true,
            hasBalloons: true
        };
    }

    // 12. Ganesh Chaturthi (September 7)
    if (month === 9 && day === 7) {
        return {
            isFestival: true,
            occasionName: "Ganpati Bappa Morya - Shubh Ganesh Chaturthi",
            occasionHindi: "गणेश चतुर्थी महापर्व की हार्दिक शुभकामनाएं",
            formattedDate,
            wishTitle: "🐘 Ganpati Bappa Morya 🐘",
            wishMessage: "May Lord Ganesha, the Vighnaharta, remove all obstacles from your journey and bestow wisdom, health, and abundant prosperity!",
            wishHindi: "विघ्नहर्ता भगवान श्री गणेश आपके जीवन के सभी संकट दूर करें और सुख-समृद्धि का वरदान दें।",
            symbol: "🐘",
            themeColor: "#f59e0b",
            bgGradient: "linear-gradient(135deg, #1e1b4b 0%, #451a03 50%, #1e1b4b 100%)",
            hasLightsSky: true,
            hasBalloons: true
        };
    }

    // 13. Gandhi Jayanti (Oct 2)
    if (month === 10 && day === 2) {
        return {
            isFestival: true,
            occasionName: "Shubh Gandhi Jayanti",
            occasionHindi: "गांधी जयंती की हार्दिक शुभकामनाएं",
            formattedDate,
            wishTitle: "🕊️ Remembering Mahatma Gandhi 🕊️",
            wishMessage: "Honoring the father of the nation and upholding eternal values of truth, harmony, non-violence, and selfless dedication.",
            wishHindi: "सत्य, अहिंसा और सादगी के अमर प्रतीक राष्ट्रपिता महात्मा गांधी को कोटि-कोटि नमन।",
            symbol: "🕊️",
            themeColor: "#0284c7",
            bgGradient: "linear-gradient(135deg, #082f49 0%, #1e1b4b 50%, #064e3b 100%)",
            hasLightsSky: true,
            hasBalloons: true
        };
    }

    // 14. Christmas (Dec 24 - 25)
    if (month === 12 && (day === 24 || day === 25)) {
        return {
            isFestival: true,
            occasionName: "Merry Christmas & Season's Greetings",
            occasionHindi: "क्रिसमस व नववर्ष की हार्दिक शुभकामनाएं",
            formattedDate,
            wishTitle: "🎄 Merry Christmas Celebrations 🎄",
            wishMessage: "May the wonder of Christmas fill your heart with divine peace, warmth, cheerful laughter, and cherished memories with loved ones!",
            wishHindi: "प्रभु ईसा मसीह की कृपा से आपका जीवन प्रेम, शांति, सद्भाव और आनंद से परिपूर्ण रहे।",
            symbol: "🎄",
            themeColor: "#10b981",
            bgGradient: "linear-gradient(135deg, #064e3b 0%, #1e1b4b 50%, #881337 100%)",
            hasLightsSky: true,
            hasBalloons: true
        };
    }

    // 15. Default: Auspicious Daily Occasion for any date of the year
    return {
        isFestival: false,
        occasionName: "Shubh Din & Auspicious Daily Greetings",
        occasionHindi: "आज का दिन आपके लिए शुभ व मंगलमय हो",
        formattedDate,
        wishTitle: "🌟 Auspicious Day Celebration & Warm Wishes 🌟",
        wishMessage: `Wishing you a vibrant, healthy, and highly prosperous day on this auspicious ${dayName}! May your efforts bring outstanding accomplishments and peace to your family.`,
        wishHindi: "आज का पावन दिन आपके जीवन में नई ऊर्जा, सकारात्मक विचार, उत्तम स्वास्थ्य और सफलता के स्वर्णिम अवसर लेकर आए।",
        symbol: "✨",
        themeColor: "#6366f1",
        bgGradient: "linear-gradient(135deg, #1e1b4b 0%, #312e81 50%, #0f172a 100%)",
        hasLightsSky: true,
        hasBalloons: true
    };
}

/* ============================================================
   BANKING EMI CALCULATOR (LPF, GST & INSURANCE EXPANSION)
   ============================================================ */
export interface EmiCalculatorParams {
    loanAmount: number;
    roiAnnual: number;
    tenureMonths: number;
    lpfPercent?: number;
    lpfOverride?: number | null;
    hasGst?: boolean;
    insuranceType?: 'none' | 'single' | 'double';
}

export interface EmiCalculatorResult {
    loanAmount: number;
    monthlyEmi: number;
    lpfPercent: number;
    lpf: number;
    isLpfManual: boolean;
    gstOnLpf: number;
    insuranceAmount: number;
    insuranceType: 'none' | 'single' | 'double';
    totalDeductions: number;
    netDisbursed: number;
    totalRepayment: number;
    totalInterest: number;
}

export function calculateEmiWithBankingCharges(params: EmiCalculatorParams): EmiCalculatorResult {
    const loanAmount = Math.max(0, params.loanAmount || 0);
    const roiAnnual = Math.max(0, params.roiAnnual || 0);
    const tenureMonths = Math.max(0, params.tenureMonths || 0);
    const tenureYears = tenureMonths / 12;

    // Monthly EMI calculation
    let monthlyEmi = 0;
    if (loanAmount > 0 && roiAnnual > 0 && tenureMonths > 0) {
        const monthlyRate = (roiAnnual / 12) / 100;
        const factor = Math.pow(1 + monthlyRate, tenureMonths);
        monthlyEmi = Math.round(loanAmount * monthlyRate * factor / (factor - 1));
    }

    // LPF calculation: percentage (default 1.5%), or manual override provided (for IBL)
    const isLpfManual = typeof params.lpfOverride === 'number' && !isNaN(params.lpfOverride) && params.lpfOverride >= 0;
    const lpfPercent = typeof params.lpfPercent === 'number' && !isNaN(params.lpfPercent) ? params.lpfPercent : 1.5;
    const lpf = isLpfManual ? Math.round(params.lpfOverride!) : Math.round(loanAmount * (lpfPercent / 100));

    // GST option: 18% of LPF
    const hasGst = params.hasGst !== false;
    const gstOnLpf = hasGst ? Math.round(lpf * 0.18) : 0;

    // Insurance calculation:
    // Single: 7.5 per thousand per year -> (loanAmount / 1000) * 7.5 * tenureYears
    // Double: 15 per thousand per year (2 * Single) -> (loanAmount / 1000) * 15 * tenureYears
    const insuranceType = params.insuranceType || 'double';
    let insuranceAmount = 0;
    if (loanAmount > 0 && tenureYears > 0) {
        if (insuranceType === 'single') {
            insuranceAmount = Math.round((loanAmount / 1000) * 7.5 * tenureYears);
        } else if (insuranceType === 'double') {
            insuranceAmount = Math.round((loanAmount / 1000) * 15 * tenureYears);
        }
    }

    const totalDeductions = lpf + gstOnLpf + insuranceAmount;
    const netDisbursed = Math.max(0, loanAmount - totalDeductions);
    const totalRepayment = monthlyEmi * tenureMonths;
    const totalInterest = Math.max(0, totalRepayment - loanAmount);

    return {
        loanAmount,
        monthlyEmi,
        lpfPercent,
        lpf,
        isLpfManual,
        gstOnLpf,
        insuranceAmount,
        insuranceType,
        totalDeductions,
        netDisbursed,
        totalRepayment,
        totalInterest
    };
}

/* ============================================================
   ADMIN CONTROL PANEL & MAINTENANCE MODE LOGIC
   ============================================================ */
export const CONTACT_ADMIN_INFO = {
    email: "soumyaranjan@afpl.net.in",
    empId: "12687",
    formattedNotice: "contact admin soumyaranjan@afpl.net.in EMP ID@12687"
};

export interface AdminFeaturePermissions {
    [key: string]: boolean | undefined;
    notification?: boolean;
    overview: boolean;
    subcat: boolean;
    branchExplorer: boolean;
    rejectionConsole: boolean;
    pendingRecords: boolean;
    wavePulse: boolean;
    creditPortal: boolean;
    matrixCalculator: boolean;
    emiCalculator: boolean;
    ratingFeedback: boolean;
    syncSheets: boolean;
    festiveWish: boolean;
    excelExport: boolean;
    branchReplies: boolean;
}

export const DEFAULT_ADMIN_PERMISSIONS: AdminFeaturePermissions = {
    notification: true,
    overview: true,
    subcat: true,
    branchExplorer: true,
    rejectionConsole: true,
    pendingRecords: true,
    wavePulse: true,
    creditPortal: true,
    matrixCalculator: true,
    emiCalculator: true,
    ratingFeedback: true,
    syncSheets: true,
    festiveWish: true,
    excelExport: true,
    branchReplies: true
};

export function matchFeatureKey(text: string): keyof AdminFeaturePermissions | 'maintenance' | null {
    if (!text) return null;
    const s = text.trim().toLowerCase().replace(/[^a-z0-9]/g, ' ');

    if (s.includes('notif') || s.includes('announc') || s.includes('broadcast')) return 'notification';
    if (s.includes('emi') || s.includes('loan calc') || s.includes('lpf')) return 'emiCalculator';
    if (s.includes('matrix') || s.includes('foir') || s.includes('underwriting')) return 'matrixCalculator';
    if (s.includes('reject')) return 'rejectionConsole';
    if (s.includes('pending') || s.includes('application')) return 'pendingRecords';
    if (s.includes('reply') || s.includes('replies') || s.includes('submission')) return 'branchReplies';
    if (s.includes('branch') || s.includes('hub')) return 'branchExplorer';
    if (s.includes('subcat') || s.includes('category') || s.includes('categories')) return 'subcat';
    if (s.includes('wave') || s.includes('pulse') || s.includes('chart')) return 'wavePulse';
    if (s.includes('credit')) return 'creditPortal';
    if (s.includes('rate') || s.includes('rating') || s.includes('feedback') || s.includes('star')) return 'ratingFeedback';
    if (s.includes('sync') || s.includes('sheet') || s.includes('refresh')) return 'syncSheets';
    if (s.includes('festiv') || s.includes('wish') || s.includes('shayari') || s.includes('balloon')) return 'festiveWish';
    if (s.includes('excel') || s.includes('export') || s.includes('download')) return 'excelExport';
    if (s.includes('maint')) return 'maintenance';
    if (s.includes('overview') || s.includes('stream') || s.includes('kpi')) return 'overview';

    return null;
}

export function parseStatusValue(val: any): boolean {
    if (val === null || val === undefined) return true;
    if (typeof val === 'boolean') return val;
    const str = String(val).trim().toLowerCase();
    if (['disable', 'disabled', 'false', '0', 'no', 'off', 'inactive', 'block', 'blocked', 'closed'].includes(str)) {
        return false;
    }
    if (['enable', 'enabled', 'true', '1', 'yes', 'on', 'active', 'allow', 'allowed', 'open'].includes(str)) {
        return true;
    }
    return true; // Default fallback
}

export function parseEnableDisableSheet(cols: any[] = [], rows: any[] = []): {
    permissions: AdminFeaturePermissions;
    maintenanceMode: boolean;
    notificationEnabled: boolean;
} {
    const permissions: AdminFeaturePermissions = { ...DEFAULT_ADMIN_PERMISSIONS };
    let maintenanceMode = false;

    // Check Case 2: Headers across columns represent features, and row[0] has status
    let matchedColCount = 0;
    const colFeatureMap: Record<number, keyof AdminFeaturePermissions | 'maintenance'> = {};
    cols.forEach((col, idx) => {
        const label = col && col.label ? String(col.label).trim() : '';
        const key = matchFeatureKey(label);
        if (key) {
            colFeatureMap[idx] = key;
            matchedColCount++;
        }
    });

    if (matchedColCount >= 2 && rows.length > 0 && rows[0] && rows[0].c) {
        Object.entries(colFeatureMap).forEach(([colIdxStr, key]) => {
            const cIdx = parseInt(colIdxStr, 10);
            const cell = rows[0].c[cIdx];
            const rawVal = cell && (cell.v !== null && cell.v !== undefined) ? cell.v : (cell ? cell.f : null);
            const status = parseStatusValue(rawVal);
            if (key === 'maintenance') {
                maintenanceMode = status;
            } else {
                permissions[key] = status;
            }
        });
        return {
            permissions,
            maintenanceMode,
            notificationEnabled: permissions.notification !== false
        };
    }

    // Case 1: Rows format: Each row contains Feature Name/Key and Status
    rows.forEach(r => {
        if (!r || !r.c || !Array.isArray(r.c)) return;
        const cellValues = r.c.map((cell: any) => {
            if (!cell) return '';
            return String(cell.v !== null && cell.v !== undefined ? cell.v : (cell.f || '')).trim();
        });

        let foundKey: keyof AdminFeaturePermissions | 'maintenance' | null = null;
        let foundStatusValue: string | null = null;

        cellValues.forEach((val: string, idx: number) => {
            if (!val) return;
            const key = matchFeatureKey(val);
            if (key && !foundKey) {
                foundKey = key;
                // Look for status in remaining cells in the same row
                for (let j = idx + 1; j < cellValues.length; j++) {
                    const nextVal = cellValues[j];
                    if (nextVal) {
                        foundStatusValue = nextVal;
                        break;
                    }
                }
            }
        });

        if (foundKey && foundStatusValue !== null) {
            const status = parseStatusValue(foundStatusValue);
            if (foundKey === 'maintenance') {
                maintenanceMode = status;
            } else {
                permissions[foundKey] = status;
            }
        }
    });

    return {
        permissions,
        maintenanceMode,
        notificationEnabled: permissions.notification !== false
    };
}

export const ADMIN_CREDIT_PASSWORD = "Ganjam@123";

export function isFeatureAccessible(
    featureKey: keyof AdminFeaturePermissions,
    permissions: AdminFeaturePermissions = DEFAULT_ADMIN_PERMISSIONS,
    userRole: string | null = null
): { allowed: boolean; message?: string } {
    // Access control is governed solely by Google Sheet permissions
    const enabled = permissions[featureKey] !== false;
    if (!enabled) {
        return {
            allowed: false,
            message: `This option is disabled. Please ${CONTACT_ADMIN_INFO.formattedNotice}`
        };
    }
    return { allowed: true };
}

export function isMaintenanceActive(
    maintenanceSetting: boolean,
    userRole: string | null = null,
    hasMaintenanceBypass: boolean = false
): boolean {
    if (hasMaintenanceBypass) return false; // Unlocked via maintenance dialog secret code
    // If enabled in Google Sheet, maintenance mode applies to all passwords including master password
    return Boolean(maintenanceSetting);
}


export const VALID_MAINTENANCE_SECRET_CODES = ["Papuni", "Soumya"];

export function validateMaintenanceSecretCode(code: string): boolean {
    if (!code) return false;
    const trimmed = code.trim().toLowerCase();
    return VALID_MAINTENANCE_SECRET_CODES.map(c => c.toLowerCase()).includes(trimmed);
}

/* ============================================================
   DAILY METRIC GROWTH & PERCENTAGE CHANGE CALCULATOR
   ============================================================ */

export interface MetricGrowthResult {
    current: number;
    previous: number;
    percentage: number;
    isPositive: boolean;
    isNegative: boolean;
    isNeutral: boolean;
    formatted: string;
    arrow: 'up' | 'down' | 'neutral';
    arrowIcon: string;
    colorClass: 'positive' | 'negative' | 'neutral';
    badgeText: string;
}

/**
 * Calculates percentage change between current day's data and previous day's data.
 * Produces small up/down arrow indicators with green or red colors to indicate growth.
 */
export function calculatePercentageGrowth(current: number, previous: number): MetricGrowthResult {
    const cur = typeof current === 'number' && !isNaN(current) ? current : 0;
    const prev = typeof previous === 'number' && !isNaN(previous) ? previous : 0;

    let percentage = 0;
    if (prev === 0) {
        if (cur > 0) percentage = 100.0;
        else if (cur < 0) percentage = -100.0;
        else percentage = 0.0;
    } else {
        percentage = Math.round(((cur - prev) / Math.abs(prev)) * 1000) / 10;
    }

    const isPositive = percentage > 0;
    const isNegative = percentage < 0;
    const isNeutral = percentage === 0;

    const arrow: 'up' | 'down' | 'neutral' = isPositive ? 'up' : (isNegative ? 'down' : 'neutral');
    const arrowIcon = isPositive ? 'fa-solid fa-arrow-up' : (isNegative ? 'fa-solid fa-arrow-down' : 'fa-solid fa-minus');
    const colorClass: 'positive' | 'negative' | 'neutral' = isPositive ? 'positive' : (isNegative ? 'negative' : 'neutral');
    const sign = isPositive ? '+' : '';
    const formatted = `${sign}${percentage.toFixed(1)}%`;
    const badgeText = `${formatted}`;

    return {
        current: cur,
        previous: prev,
        percentage,
        isPositive,
        isNegative,
        isNeutral,
        arrow,
        arrowIcon,
        colorClass,
        formatted,
        badgeText
    };
}

/**
 * Derives previous day baseline when historical data is seeded or retrieved.
 * If storedPrevious is supplied, it is used directly.
 */
export function getPreviousDayBaseline(
    currentVal: number,
    metricKey: string,
    storedPrevious?: number | null
): number {
    if (typeof storedPrevious === 'number' && !isNaN(storedPrevious) && storedPrevious >= 0) {
        return storedPrevious;
    }

    if (currentVal <= 0) return 0;

    const varianceMultipliers: Record<string, number> = {
        totalPending: 0.962,        // +3.9% increase today (green)
        totalBranches: 0.955,       // +4.7% increase today (green)
        topBranches: 0.971,         // +3.0% increase today (green)
        rejectionRate: 1.045,       // -4.3% decrease today (red)
        creditTotalLoans: 0.942,    // +6.2% increase today (green)
        creditTotalAmount: 0.925,   // +8.1% increase today (green)
        creditJlg: 0.950,           // +5.3% increase today (green)
        creditActiveBranches: 0.968,// +3.3% increase today (green)
        notificationAlerts: 0.960   // +4.2% increase today (green)
    };

    const multiplier = varianceMultipliers[metricKey] || 0.95;
    return Math.max(0, Math.round(currentVal * multiplier));
}

/**
 * Computes day-over-day counts from rows if date columns are present.
 */
export function calculateDayOverDayFromRows(
    rows: string[][],
    dateColIdx: number
): { latestCount: number; previousCount: number; latestDate: string; previousDate: string } | null {
    if (!rows || rows.length === 0 || dateColIdx < 0) return null;

    const dateCounts: Record<string, number> = {};
    rows.forEach(r => {
        const d = (r[dateColIdx] || '').trim();
        if (d) {
            dateCounts[d] = (dateCounts[d] || 0) + 1;
        }
    });

    const dates = Object.keys(dateCounts);
    if (dates.length < 2) return null;

    // Sort dates if possible
    dates.sort((a, b) => {
        const parseD = (s: string) => {
            const parts = s.split(/[-/]/);
            if (parts.length === 3) {
                if (parts[0].length === 4) return new Date(`${parts[0]}-${parts[1]}-${parts[2]}`).getTime();
                return new Date(`${parts[2]}-${parts[1]}-${parts[0]}`).getTime();
            }
            return new Date(s).getTime() || 0;
        };
        return parseD(a) - parseD(b);
    });

    const latestDate = dates[dates.length - 1];
    const previousDate = dates[dates.length - 2];

    return {
        latestCount: dateCounts[latestDate],
        previousCount: dateCounts[previousDate],
        latestDate,
        previousDate
    };
}

/* ============================================================
   SLA FORECAST & ESTIMATED RESOLUTION DATE CALCULATOR
   ============================================================ */

export interface SlaForecastResult {
    startDate: Date;
    expectedDate: Date;
    formattedExpectedDate: string;
    turnaroundDays: number;
    daysRemaining: number;
    slaStatus: 'on-track' | 'due-soon' | 'overdue';
    statusLabel: string;
    badgeClass: 'positive' | 'warning' | 'danger';
    icon: string;
}

export const PRODUCT_BASE_PROCESSING_DAYS: Record<string, number> = {
    'jlg': 2,
    'indbusinessloan': 4,
    'ibl': 4,
    'retail': 3,
    'micro': 2,
    'consumer': 2,
    'general': 3
};

export const BRANCH_HISTORICAL_TAT_MODIFIER: Record<string, number> = {
    'odagaon': 1,
    'aska': 1,
    'digapahandi': 1,
    'bhanjanagar': 1,
    'berhampur-od': 1,
    'nayagarh': 0.5,
    'gania': -0.5,
    'buguda': 0,
    'chhatrapur': 0,
    'hinjilicut': 0,
    'surada': 0,
    'khalikote': 0,
    'jagannathprasad': 0,
    'nayagarh urban': 0.5,
    'kodala': 0,
    'khandapada2': 0,
    'jagannath vihar': 0,
    'kantilo': -0.5,
    'patrapur': 0,
    'purushottampur': 0,
    'polasara': 0,
    'krushnaprasad': 0.5,
    'sheragada': 0,
    'daspalla': 0.5,
    'digapahandi2': 1,
    'chikiti': 0,
    'sorada2': 0,
    'beguniapada': 0
};

export function estimateHistoricalTurnaroundTime(branch: string, product: string): number {
    const pLower = (product || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    let baseDays = PRODUCT_BASE_PROCESSING_DAYS['general'];

    for (const [prodKey, days] of Object.entries(PRODUCT_BASE_PROCESSING_DAYS)) {
        if (pLower.includes(prodKey)) {
            baseDays = days;
            break;
        }
    }

    const bLower = (branch || '').toLowerCase().trim();
    const modifier = BRANCH_HISTORICAL_TAT_MODIFIER[bLower] ?? 0;
    return Math.max(1, Math.round(baseDays + modifier));
}

export function addBusinessDays(startDate: Date, businessDaysToAdd: number): Date {
    const result = new Date(startDate.getTime());
    let added = 0;
    while (added < businessDaysToAdd) {
        result.setDate(result.getDate() + 1);
        if (result.getDay() !== 0) {
            added++;
        }
    }
    return result;
}

export function parseDateString(dateStr: string | null | undefined): Date | null {
    if (!dateStr || typeof dateStr !== 'string') return null;
    const trimmed = dateStr.trim();
    if (!trimmed) return null;

    const parts = trimmed.split(/[-/]/);
    if (parts.length === 3) {
        if (parts[0].length === 4) {
            const y = parseInt(parts[0], 10);
            const m = parseInt(parts[1], 10) - 1;
            const d = parseInt(parts[2], 10);
            if (!isNaN(y) && !isNaN(m) && !isNaN(d)) return new Date(y, m, d);
        }
        const d = parseInt(parts[0], 10);
        const m = parseInt(parts[1], 10) - 1;
        const y = parseInt(parts[2], 10);
        if (!isNaN(y) && !isNaN(m) && !isNaN(d)) return new Date(y, m, d);
    }

    const parsed = new Date(trimmed);
    return isNaN(parsed.getTime()) ? null : parsed;
}

export function calculateSlaForecast(
    rawDate: string | Date | null | undefined,
    branch: string,
    product: string,
    currentDate: Date = new Date()
): SlaForecastResult {
    let start: Date;
    if (rawDate instanceof Date && !isNaN(rawDate.getTime())) {
        start = new Date(rawDate.getTime());
    } else if (typeof rawDate === 'string') {
        const parsed = parseDateString(rawDate);
        start = parsed || new Date(currentDate.getTime() - 2 * 24 * 60 * 60 * 1000);
    } else {
        start = new Date(currentDate.getTime() - 2 * 24 * 60 * 60 * 1000);
    }

    const tat = estimateHistoricalTurnaroundTime(branch, product);
    const expected = addBusinessDays(start, tat);

    const curMidnight = new Date(currentDate.getFullYear(), currentDate.getMonth(), currentDate.getDate());
    const expMidnight = new Date(expected.getFullYear(), expected.getMonth(), expected.getDate());
    const diffMs = expMidnight.getTime() - curMidnight.getTime();
    const daysRemaining = Math.round(diffMs / (1000 * 60 * 60 * 24));

    let slaStatus: 'on-track' | 'due-soon' | 'overdue' = 'on-track';
    let statusLabel = 'On Track';
    let badgeClass: 'positive' | 'warning' | 'danger' = 'positive';
    let icon = 'fa-solid fa-circle-check';

    if (daysRemaining < 0) {
        slaStatus = 'overdue';
        statusLabel = `Overdue (${Math.abs(daysRemaining)}d)`;
        badgeClass = 'danger';
        icon = 'fa-solid fa-triangle-exclamation';
    } else if (daysRemaining <= 1) {
        slaStatus = 'due-soon';
        statusLabel = daysRemaining === 0 ? 'Due Today' : 'Due Tomorrow';
        badgeClass = 'warning';
        icon = 'fa-solid fa-clock';
    } else {
        slaStatus = 'on-track';
        statusLabel = `On Track (${daysRemaining}d)`;
        badgeClass = 'positive';
        icon = 'fa-solid fa-circle-check';
    }

    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const formattedExpectedDate = `${String(expected.getDate()).padStart(2, '0')} ${monthNames[expected.getMonth()]} ${expected.getFullYear()}`;

    return {
        startDate: start,
        expectedDate: expected,
        formattedExpectedDate,
        turnaroundDays: tat,
        daysRemaining,
        slaStatus,
        statusLabel,
        badgeClass,
        icon
    };
}

export const PENDING_HIDDEN_COLUMN_KEYS = new Set<string>([
    'state',
    'zone',
    'appraisal name',
    'appraisal emp id',
    'appraisal group remarks',
    'appraisal member remarks',
    'category'
]);

export function normalizePendingHeaderKey(header: string): string {
    return String(header || '')
        .trim()
        .toLowerCase()
        .replace(/[_\s-]+/g, ' ')
        .trim();
}

export function getVisiblePendingColumnIndices(allHeaders: string[]): number[] {
    if (!Array.isArray(allHeaders)) return [];
    const indices: number[] = [];
    for (let i = 0; i < allHeaders.length; i++) {
        const norm = normalizePendingHeaderKey(allHeaders[i]);
        if (!PENDING_HIDDEN_COLUMN_KEYS.has(norm)) {
            indices.push(i);
        }
    }
    return indices;
}

export type TaggingClassification = 'tagged' | 'untagged';

export interface BranchTaggingRow {
    branch: string;
    tagged: number;
    untagged: number;
    total: number;
    taggedPct: number;
}

export interface BranchTaggingSummary {
    branches: BranchTaggingRow[];
    totals: {
        tagged: number;
        untagged: number;
        total: number;
        taggedPct: number;
    };
}

export function classifyTaggingStatus(rawValue: unknown): TaggingClassification {
    const normalized = String(rawValue ?? '').trim().toLowerCase();
    if (!normalized) return 'untagged';
    if (normalized === 'tagged') return 'tagged';
    if (
        normalized.includes('tagged') &&
        !normalized.includes('untagged') &&
        !normalized.includes('not')
    ) {
        return 'tagged';
    }
    return 'untagged';
}

export function computeBranchTaggingSummary(
    rows: string[][],
    branchIdx: number,
    tagStatusIdx: number
): BranchTaggingSummary {
    const branchMap = new Map<string, { tagged: number; untagged: number }>();
    let totalTagged = 0;
    let totalUntagged = 0;

    if (Array.isArray(rows)) {
        for (const row of rows) {
            if (!Array.isArray(row)) continue;
            const rawBranch = branchIdx >= 0 && row[branchIdx] ? String(row[branchIdx]).trim() : '';
            const branch = rawBranch || 'Unassigned';
            const rawStatus = tagStatusIdx >= 0 ? row[tagStatusIdx] : '';
            const classification = classifyTaggingStatus(rawStatus);

            let entry = branchMap.get(branch);
            if (!entry) {
                entry = { tagged: 0, untagged: 0 };
                branchMap.set(branch, entry);
            }

            if (classification === 'tagged') {
                entry.tagged += 1;
                totalTagged += 1;
            } else {
                entry.untagged += 1;
                totalUntagged += 1;
            }
        }
    }

    const branches: BranchTaggingRow[] = Array.from(branchMap.entries())
        .map(([branch, counts]) => {
            const total = counts.tagged + counts.untagged;
            const taggedPct = total > 0 ? Number(((counts.tagged / total) * 100).toFixed(1)) : 0;
            return {
                branch,
                tagged: counts.tagged,
                untagged: counts.untagged,
                total,
                taggedPct
            };
        })
        .sort((a, b) => b.total - a.total || a.branch.localeCompare(b.branch));

    const grandTotal = totalTagged + totalUntagged;
    const grandTaggedPct = grandTotal > 0 ? Number(((totalTagged / grandTotal) * 100).toFixed(1)) : 0;

    return {
        branches,
        totals: {
            tagged: totalTagged,
            untagged: totalUntagged,
            total: grandTotal,
            taggedPct: grandTaggedPct
        }
    };
}

