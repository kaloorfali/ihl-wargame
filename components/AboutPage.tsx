import Link from 'next/link';
import { Shield, ArrowRight } from 'lucide-react';
import { ContactMenu } from './common/ContactMenu';

function Header() {
    return (
        <header
            className="fixed top-0 left-0 right-0 z-50 px-4 py-4 transition-all duration-300 sm:px-6"
            style={{
                backgroundColor: 'rgba(10, 10, 10, 0.85)',
                backdropFilter: 'blur(12px)',
                borderBottom: '1px solid rgba(255,255,255,0.06)',
            }}
        >
            <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
                <Link
                    href="/"
                    className="flex items-center gap-3 hover:opacity-80 transition-opacity"
                >
                    <div className="flex items-center justify-center w-9 h-9 rounded-lg bg-blue-600/15">
                        <Shield className="w-5 h-5 text-blue-500" strokeWidth={1.5} />
                    </div>
                    <span
                        className="text-gray-100 font-semibold tracking-tight font-sans"
                        style={{ fontSize: '1.125rem' }}
                    >
                        IHL Wargame
                    </span>
                </Link>

                <nav className="flex items-center gap-3 sm:gap-6 lg:gap-8">
                    <Link
                        href="/"
                        className="text-gray-100 text-sm font-medium"
                    >
                        Home
                    </Link>
                    <ContactMenu className="hidden md:block" />

                    <Link
                        href="/sandbox"
                        className="flex items-center gap-2 rounded-full px-3 py-2.5 text-sm font-medium text-white transition-all duration-200 hover:scale-[1.02] active:scale-[0.98] sm:px-5"
                        style={{
                            background: 'linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%)',
                            boxShadow: '0 0 20px rgba(37, 99, 235, 0.3), 0 2px 8px rgba(0, 0, 0, 0.3)',
                        }}
                    >
                        Enter Sandbox
                        <ArrowRight className="w-4 h-4" />
                    </Link>
                </nav>
            </div>
        </header>
    );
}

function AboutPage() {
    return (
        <div id="about-container" className="min-h-dvh w-full overflow-y-auto overflow-x-hidden bg-[#0a0a0a]">
            <Header />

            <main className="max-w-3xl mx-auto px-4 pt-32 pb-20 sm:px-8">
                {/* Title Section */}
                <header className="text-center mb-16">
                    <h1
                        className="text-gray-100 leading-tight mb-4"
                        style={{
                            fontFamily: 'Georgia, "Times New Roman", serif',
                            fontSize: 'clamp(1.75rem, 4vw, 2.5rem)',
                            letterSpacing: '-0.01em',
                        }}
                    >
                        IHL Wargame: A Digital Pedagogical Framework for International Humanitarian Law Education
                    </h1>
                    <p className="text-gray-400 text-lg mb-6" style={{ fontFamily: 'Georgia, "Times New Roman", serif' }}>
                        Bridging the Gap Between Legal Theory and Operational Practice in Armed Conflict Training
                    </p>
                    <p className="text-gray-500 text-sm">
                        Version 1.0 | 2026
                    </p>
                </header>

                {/* Abstract */}
                <section className="mb-16">
                    <h2
                        className="text-gray-200 text-xl font-semibold mb-6 pb-2 border-b border-gray-800"
                        style={{ fontFamily: 'Georgia, "Times New Roman", serif' }}
                    >
                        Abstract
                    </h2>
                    <p className="text-gray-300 leading-relaxed" style={{ lineHeight: '1.8' }}>
                        The effective teaching of International Humanitarian Law (IHL) has long been constrained by a fundamental pedagogical challenge: the principles governing armed conflict—distinction, proportionality, and precautions in attack—are inherently contextual and operational, yet conventional legal education relies primarily on static case analysis and doctrinal exposition. IHL Wargame addresses this gap by providing an interactive tactical simulation environment that enables learners to construct military scenarios, visualize engagement decisions, and receive AI-assisted legal analysis in real time. The platform integrates geographic information systems, standardized military symbology, and large language models trained on IHL doctrine to facilitate scenario-based learning that bridges theoretical knowledge and practical application. This document presents the rationale, methodology, and potential applications of IHL Wargame for university law programs, humanitarian organizations, and policy research institutions.
                    </p>
                </section>

                {/* Introduction */}
                <section className="mb-16">
                    <h2
                        className="text-gray-200 text-xl font-semibold mb-6 pb-2 border-b border-gray-800"
                        style={{ fontFamily: 'Georgia, "Times New Roman", serif' }}
                    >
                        Introduction: The Pedagogical Challenge
                    </h2>

                    <p className="text-gray-300 leading-relaxed mb-6" style={{ lineHeight: '1.8' }}>
                        International Humanitarian Law, also known as the law of armed conflict or <em>jus in bello</em>, constitutes the body of international law that regulates the conduct of hostilities and seeks to limit the effects of armed conflict. Its core principles—distinction between combatants and civilians (Article 48, Additional Protocol I), proportionality in attack (Article 51(5)(b), Additional Protocol I), and the obligation to take precautions (Article 57, Additional Protocol I)—form the legal framework within which all military operations must be conducted. These principles are not abstract legal constructs but operational requirements that must be applied in real time, often under conditions of uncertainty, time pressure, and incomplete information.
                    </p>

                    <p className="text-gray-300 leading-relaxed mb-6" style={{ lineHeight: '1.8' }}>
                        Traditional approaches to IHL education have relied heavily on classroom instruction, case law analysis, and retrospective examination of historical incidents. While these methods effectively convey doctrinal content, they face inherent limitations in preparing learners for the application of legal principles in dynamic operational contexts. The analysis of past conflicts, though valuable, presents legal questions as already resolved—the facts are established, the decision has been made, and the consequences are known. This retrospective orientation contrasts sharply with the prospective nature of targeting decisions, where legal advisors must assess compliance before an action is taken, based on information that is often incomplete or contested.
                    </p>

                    <p className="text-gray-300 leading-relaxed mb-6" style={{ lineHeight: '1.8' }}>
                        The pedagogical gap is further widened by the inaccessibility of practical training tools. Military organizations employ sophisticated simulation systems for operational training, but these platforms are typically classified, proprietary, or require specialized infrastructure unavailable to civilian educational institutions. Commercial wargaming software, while more accessible, lacks integration with legal analysis frameworks and was not designed with IHL training objectives in mind. The result is a significant asymmetry: those who most need practical training in IHL application—law students, humanitarian workers, policy researchers—have the least access to realistic scenario-based learning environments.
                    </p>

                    <p className="text-gray-300 leading-relaxed" style={{ lineHeight: '1.8' }}>
                        IHL Wargame was developed to address this gap. It provides an open, web-based platform that enables users to construct tactical scenarios, place military units with standardized symbology, draw engagement graphics, and receive AI-assisted analysis of IHL compliance. The platform is designed specifically for educational contexts, emphasizing accessibility, pedagogical flexibility, and integration of legal reasoning into scenario design. It does not seek to replace professional military simulation systems or authoritative legal advice, but rather to provide a practical learning environment where theoretical knowledge can be applied, tested, and refined.
                    </p>
                </section>

                {/* Problem Statement */}
                <section className="mb-16">
                    <h2
                        className="text-gray-200 text-xl font-semibold mb-6 pb-2 border-b border-gray-800"
                        style={{ fontFamily: 'Georgia, "Times New Roman", serif' }}
                    >
                        Problem Statement: Barriers to Effective IHL Education
                    </h2>

                    <h3 className="text-gray-200 text-lg font-medium mb-4 mt-8" style={{ fontFamily: 'Georgia, "Times New Roman", serif' }}>
                        The Theory-Practice Divide
                    </h3>
                    <p className="text-gray-300 leading-relaxed mb-6" style={{ lineHeight: '1.8' }}>
                        The principles of IHL are fundamentally context-dependent. Whether an attack satisfies the proportionality requirement cannot be determined in the abstract; it requires assessment of the concrete and direct military advantage anticipated, the expected incidental civilian harm, and the feasibility of alternative means or methods of attack. These assessments depend on geographic factors (urban versus rural terrain, proximity to civilian infrastructure), temporal factors (time of day, duration of operations), and informational factors (intelligence reliability, target identification confidence). Yet academic instruction necessarily abstracts from these contextual variables, presenting legal principles as rules to be memorized rather than judgments to be exercised.
                    </p>
                    <p className="text-gray-300 leading-relaxed mb-6" style={{ lineHeight: '1.8' }}>
                        The consequence of this abstraction is that students may achieve doctrinal fluency while remaining unprepared for practical application. They can recite the elements of the proportionality test but struggle to perform the balancing assessment when confronted with a concrete scenario. They understand that distinction requires differentiating between military objectives and civilian objects but find it difficult to apply this principle when the boundaries are ambiguous—as they invariably are in contemporary armed conflicts characterized by urban warfare, non-state actors, and dual-use infrastructure.
                    </p>

                    <h3 className="text-gray-200 text-lg font-medium mb-4 mt-8" style={{ fontFamily: 'Georgia, "Times New Roman", serif' }}>
                        Inaccessibility of Professional Training Tools
                    </h3>
                    <p className="text-gray-300 leading-relaxed mb-6" style={{ lineHeight: '1.8' }}>
                        Military organizations have long recognized the value of simulation-based training for operational decision-making. Systems such as the Joint Conflict and Tactical Simulation (JCATS), Virtual Battlespace (VBS), and various command post exercise platforms enable personnel to practice tactical planning and execution in realistic virtual environments. These systems incorporate detailed terrain modeling, force-on-force dynamics, and realistic operational constraints. However, they are designed for military users, often contain classified components, require dedicated hardware and network infrastructure, and are not available to civilian institutions.
                    </p>
                    <p className="text-gray-300 leading-relaxed mb-6" style={{ lineHeight: '1.8' }}>
                        The commercial gaming industry has produced numerous tactical and strategic games, some with considerable realism. Yet these products are designed for entertainment rather than education, lack integration with legal frameworks, and do not facilitate the kind of structured scenario analysis required for IHL training. A law school cannot reasonably incorporate a commercial war game into its curriculum when the game provides no mechanism for legal analysis, no reference to applicable treaty provisions, and no structured methodology for assessing compliance with humanitarian principles.
                    </p>
                    <p className="text-gray-300 leading-relaxed mb-6" style={{ lineHeight: '1.8' }}>
                        The result is that universities, NGOs, and research institutions are largely excluded from practical scenario-based IHL training. They must rely on paper-based vignettes, tabletop exercises with limited interactivity, or expensive consultants who may be available only for isolated workshops. This exclusion is particularly problematic given that these institutions are responsible for training the next generation of legal advisors, humanitarian workers, and policy analysts who will shape the interpretation and application of IHL in future conflicts.
                    </p>

                    <h3 className="text-gray-200 text-lg font-medium mb-4 mt-8" style={{ fontFamily: 'Georgia, "Times New Roman", serif' }}>
                        The Challenge of Legal Analysis at Scale
                    </h3>
                    <p className="text-gray-300 leading-relaxed mb-6" style={{ lineHeight: '1.8' }}>
                        Competent IHL analysis requires specialized expertise. Assessing whether a planned attack complies with the principles of distinction, proportionality, and precautions demands not only legal knowledge but also understanding of military operations, weapon effects, intelligence assessment, and operational planning. Few individuals possess this combination of competencies, and those who do are in high demand within military legal advisory positions, international tribunals, and specialized humanitarian organizations.
                    </p>
                    <p className="text-gray-300 leading-relaxed mb-6" style={{ lineHeight: '1.8' }}>
                        In educational settings, this expertise scarcity creates a bottleneck. An instructor may design a scenario for classroom analysis, but providing individualized feedback to each student on their legal assessment is prohibitively time-consuming. Students may complete written analyses that are never reviewed in detail, or receive generic feedback that fails to address the specific reasoning errors in their work. The pedagogical value of scenario-based learning is substantially diminished when learners cannot receive timely, detailed feedback on their analytical approach.
                    </p>
                    <p className="text-gray-300 leading-relaxed mb-6" style={{ lineHeight: '1.8' }}>
                        Recent advances in artificial intelligence, particularly large language models, offer a potential solution to this scalability challenge. While AI systems cannot replace authoritative legal judgment, they can serve as pedagogical scaffolds—providing initial analysis, identifying potential issues, suggesting relevant legal provisions, and prompting learners to consider factors they may have overlooked. This AI-assisted approach does not claim to provide definitive legal conclusions but rather supports the learning process by making expert-level analysis more accessible for educational purposes.
                    </p>

                    <h3 className="text-gray-200 text-lg font-medium mb-4 mt-8" style={{ fontFamily: 'Georgia, "Times New Roman", serif' }}>
                        Fragmentation of IHL Resources
                    </h3>
                    <p className="text-gray-300 leading-relaxed" style={{ lineHeight: '1.8' }}>
                        The corpus of IHL is extensive and distributed across multiple sources. Primary treaty law includes the four Geneva Conventions of 1949 and their Additional Protocols of 1977, the Hague Conventions, the Rome Statute of the International Criminal Court, and numerous weapons treaties. Customary international humanitarian law, as documented in the ICRC's comprehensive study, supplements treaty provisions with rules binding on all states regardless of treaty ratification. Case law from international tribunals, national courts, and commissions of inquiry provides authoritative interpretation of these rules. Commentary by the ICRC, academic treatises, and military manuals offer additional guidance on application. Yet these resources are scattered across different databases, published in different formats, and require considerable expertise to navigate effectively. The learner confronting a complex scenario must simultaneously consult multiple sources, a requirement that fragments attention and impedes integrated analysis.
                    </p>
                </section>

                {/* Methodology */}
                <section className="mb-16">
                    <h2
                        className="text-gray-200 text-xl font-semibold mb-6 pb-2 border-b border-gray-800"
                        style={{ fontFamily: 'Georgia, "Times New Roman", serif' }}
                    >
                        Methodology: The IHL Wargame Approach
                    </h2>

                    <h3 className="text-gray-200 text-lg font-medium mb-4 mt-8" style={{ fontFamily: 'Georgia, "Times New Roman", serif' }}>
                        Scenario Construction Framework
                    </h3>
                    <p className="text-gray-300 leading-relaxed mb-6" style={{ lineHeight: '1.8' }}>
                        IHL Wargame provides an interactive map-based environment built on real-world geographic data through integration with OpenStreetMap and other geographic information providers. Users can navigate to any location worldwide, utilizing satellite imagery, terrain visualization, or simplified tactical map presentations as appropriate for their training objectives. The geographic foundation ensures that scenarios can incorporate realistic considerations of terrain, infrastructure, and civilian population distribution.
                    </p>
                    <p className="text-gray-300 leading-relaxed mb-6" style={{ lineHeight: '1.8' }}>
                        Military units are represented using standardized symbology compatible with NATO APP-6 and MIL-STD-2525 standards. Users can place friendly forces, enemy forces, and civilian entities on the map, specifying unit type (infantry, armor, artillery, air assets, naval vessels, and specialized units), status (active, damaged, incapacitated, surrendering, or medical), and additional contextual information. Movement arrows indicate planned or executed maneuvers, while attack arrows specify engagement vectors, weapon systems, expected blast radii, and target descriptions.
                    </p>
                    <p className="text-gray-300 leading-relaxed mb-6" style={{ lineHeight: '1.8' }}>
                        The platform supports multi-phase scenario development, enabling users to construct operations that unfold over time. Each phase represents a temporal slice of the scenario—initial disposition, movement to contact, engagement, exploitation, and consolidation—allowing learners to analyze how IHL obligations apply differently at each stage of an operation. Environmental variables including time of day, weather conditions, and civilian activity patterns can be specified to add contextual complexity.
                    </p>

                    <h3 className="text-gray-200 text-lg font-medium mb-4 mt-8" style={{ fontFamily: 'Georgia, "Times New Roman", serif' }}>
                        Working with Your Own AI
                    </h3>
                    <p className="text-gray-300 leading-relaxed mb-6" style={{ lineHeight: '1.8' }}>
                        The platform contains no language model of its own. Users who want help from one can connect an assistant they already use, such as Claude or ChatGPT, through the open Model Context Protocol (MCP). The connected assistant can read a scenario—the disposition of forces, planned engagements, environmental conditions, and operational context—create and change phases, and discuss compliance with the principles of distinction, proportionality, and precautions.
                    </p>
                    <p className="text-gray-300 leading-relaxed mb-6" style={{ lineHeight: '1.8' }}>
                        This separation is deliberate. The user chooses which model to trust with the material and can inspect every change it has made to the scenario. Users can ask for the same facts to be considered from the perspective of Blue Force, Red Force, or the civilian population, which encourages learners to consider how IHL applies to all parties to a conflict.
                    </p>
                    <p className="text-gray-300 leading-relaxed mb-6" style={{ lineHeight: '1.8' }}>
                        Rules of Engagement, operations orders, and intelligence reports can be attached to a scenario and are available to the connected assistant. Its answers are a starting point for discussion. They may be wrong, and should always be checked against the legal sources.
                    </p>

                    <h3 className="text-gray-200 text-lg font-medium mb-4 mt-8" style={{ fontFamily: 'Georgia, "Times New Roman", serif' }}>
                        Protected Site Detection and Risk Assessment
                    </h3>
                    <p className="text-gray-300 leading-relaxed mb-6" style={{ lineHeight: '1.8' }}>
                        Certain objects receive special protection under IHL. Medical facilities, religious buildings, educational institutions, and cultural property are protected from attack unless they lose that protection through use for hostile purposes. Identifying these protected sites is essential to lawful targeting, yet in practice such identification requires access to reliable geographic and institutional data.
                    </p>
                    <p className="text-gray-300 leading-relaxed mb-6" style={{ lineHeight: '1.8' }}>
                        IHL Wargame integrates with multiple geographic data providers to automatically detect protected sites within the operational area. When users place attack arrows or engagement zones, the platform queries available databases to identify hospitals, schools, religious sites, and other protected objects within the potential effect radius of planned actions. Warning markers appear on the map with citations to relevant Geneva Convention provisions, prompting users to consider whether the attack can proceed lawfully or whether modifications are required.
                    </p>
                    <p className="text-gray-300 leading-relaxed" style={{ lineHeight: '1.8' }}>
                        The platform includes a knowledge base of weapon systems and their typical effects. When users specify a munition type for an attack, the system can estimate the blast radius and potential collateral effects, facilitating proportionality assessment. This weapon effects modeling is necessarily simplified for educational purposes but provides learners with a framework for understanding how weapon selection influences legal analysis.
                    </p>

                    <h3 className="text-gray-200 text-lg font-medium mb-4 mt-8" style={{ fontFamily: 'Georgia, "Times New Roman", serif' }}>
                        Scenario Library and Structured Exercises
                    </h3>
                    <p className="text-gray-300 leading-relaxed" style={{ lineHeight: '1.8' }}>
                        The platform includes a library of pre-built scenarios designed to illustrate specific IHL principles and challenge learners with varying levels of complexity. Scenarios are categorized by difficulty (basic, intermediate, advanced) and by legal focus area (distinction, proportionality, precautions, loss of protection). Each scenario includes learning objectives, background information, and suggested discussion points for classroom use. Instructors can modify existing scenarios or create entirely new ones, building an institutional library of training materials tailored to their specific curricular needs.
                    </p>
                </section>

                {/* Target Applications */}
                <section className="mb-16">
                    <h2
                        className="text-gray-200 text-xl font-semibold mb-6 pb-2 border-b border-gray-800"
                        style={{ fontFamily: 'Georgia, "Times New Roman", serif' }}
                    >
                        Target Applications and User Communities
                    </h2>

                    <h3 className="text-gray-200 text-lg font-medium mb-4 mt-8" style={{ fontFamily: 'Georgia, "Times New Roman", serif' }}>
                        University Law Programs
                    </h3>
                    <p className="text-gray-300 leading-relaxed mb-6" style={{ lineHeight: '1.8' }}>
                        IHL Wargame is designed to integrate into university curricula addressing international humanitarian law, public international law, human rights in armed conflict, and related subjects. The platform supports seminar-based instruction where students construct scenarios, present their legal analysis, and engage in structured debate about compliance questions. Decision points with feedback give students something to compare their own assessments with, facilitating identification of reasoning errors and overlooked considerations.
                    </p>
                    <p className="text-gray-300 leading-relaxed mb-6" style={{ lineHeight: '1.8' }}>
                        For research purposes, the platform enables scholars to develop hypothetical scenarios that test the boundaries of existing legal frameworks. How do IHL principles apply to emerging technologies such as autonomous weapons systems, cyber operations, or space-based assets? What are the legal implications of urban warfare tactics that have become increasingly common in contemporary conflicts? By constructing detailed scenarios and subjecting them to systematic analysis, researchers can explore these questions in a structured environment that complements traditional doctrinal research.
                    </p>

                    <h3 className="text-gray-200 text-lg font-medium mb-4 mt-8" style={{ fontFamily: 'Georgia, "Times New Roman", serif' }}>
                        Humanitarian Organizations
                    </h3>
                    <p className="text-gray-300 leading-relaxed mb-6" style={{ lineHeight: '1.8' }}>
                        The International Committee of the Red Cross and national Red Cross and Red Crescent societies bear a special responsibility for promoting knowledge of and respect for IHL. Their training programs reach military personnel, government officials, civil society organizations, and the general public. IHL Wargame provides a tool for these dissemination activities, enabling facilitators to present complex operational scenarios in an accessible visual format and to demonstrate how legal principles translate into operational constraints.
                    </p>
                    <p className="text-gray-300 leading-relaxed mb-6" style={{ lineHeight: '1.8' }}>
                        Non-governmental organizations operating in conflict zones require staff who understand both the legal protections to which they are entitled and the operational realities that may threaten those protections. Training programs for humanitarian workers can use the platform to illustrate scenarios they may encounter—military checkpoints near medical facilities, evacuation routes through contested areas, negotiations with parties to secure humanitarian access. Understanding these scenarios from a legal perspective enhances both the safety and effectiveness of humanitarian operations.
                    </p>

                    <h3 className="text-gray-200 text-lg font-medium mb-4 mt-8" style={{ fontFamily: 'Georgia, "Times New Roman", serif' }}>
                        Military Education and Legal Advisors
                    </h3>
                    <p className="text-gray-300 leading-relaxed mb-6" style={{ lineHeight: '1.8' }}>
                        While IHL Wargame is not designed to replace professional military simulation systems, it can serve as a supplementary educational tool for military legal advisors (LEGADs), operations planners, and staff college students. The platform provides a low-overhead environment for practicing legal analysis of targeting decisions, developing familiarity with IHL provisions, and exploring edge cases that may not arise in operational training. Its accessibility allows for individual study and preparation outside formal training programs.
                    </p>
                    <p className="text-gray-300 leading-relaxed" style={{ lineHeight: '1.8' }}>
                        Rules of Engagement development and stress-testing represents another potential application. ROE documents translate legal and policy constraints into operational directives; their clarity and comprehensiveness can be evaluated by constructing scenarios that test boundary cases. What happens when the ROE authorizes action against a category of targets that, in a specific scenario, includes protected objects? How do time-sensitive targeting authorities interact with proportionality assessment requirements? The platform enables systematic exploration of these questions.
                    </p>

                    <h3 className="text-gray-200 text-lg font-medium mb-4 mt-8" style={{ fontFamily: 'Georgia, "Times New Roman", serif' }}>
                        Policy Research Institutions
                    </h3>
                    <p className="text-gray-300 leading-relaxed" style={{ lineHeight: '1.8' }}>
                        Think tanks, research institutes, and policy analysis organizations frequently engage with questions at the intersection of military operations and international law. Whether assessing the legality of specific weapon systems, analyzing the conduct of parties to ongoing conflicts, or developing policy recommendations for armed forces, these institutions benefit from tools that facilitate systematic scenario analysis. IHL Wargame provides a platform for constructing illustrative scenarios that can accompany written reports, support briefings to policymakers, or serve as the basis for structured analytical workshops.
                    </p>
                </section>

                {/* Limitations */}
                <section className="mb-16">
                    <h2
                        className="text-gray-200 text-xl font-semibold mb-6 pb-2 border-b border-gray-800"
                        style={{ fontFamily: 'Georgia, "Times New Roman", serif' }}
                    >
                        Limitations and Future Development
                    </h2>

                    <h3 className="text-gray-200 text-lg font-medium mb-4 mt-8" style={{ fontFamily: 'Georgia, "Times New Roman", serif' }}>
                        Current Limitations
                    </h3>
                    <p className="text-gray-300 leading-relaxed mb-6" style={{ lineHeight: '1.8' }}>
                        Users should be aware of several limitations. First, the platform is designed for educational purposes and does not constitute a substitute for authoritative legal advice. Warnings, feedback on decisions, and answers from a connected AI assistant should be understood as pedagogical aids rather than definitive legal determinations. Actual targeting decisions require review by qualified legal advisors with access to classified intelligence and operational context unavailable to this or any educational platform.
                    </p>
                    <p className="text-gray-300 leading-relaxed mb-6" style={{ lineHeight: '1.8' }}>
                        Second, scenario realism is necessarily limited by reliance on unclassified data sources. Geographic information from OpenStreetMap and similar providers, while extensive, may not reflect current ground truth in conflict zones. Protected site databases may be incomplete or outdated. Users should understand that scenarios constructed on this platform are illustrative rather than operationally accurate.
                    </p>
                    <p className="text-gray-300 leading-relaxed" style={{ lineHeight: '1.8' }}>
                        Third, the platform currently emphasizes single-user scenario construction and analysis. While presenter mode enables broadcasting scenarios to multiple viewers for classroom instruction, fully collaborative multi-user scenario development and competitive red-team/blue-team exercises are not yet supported.
                    </p>

                    <h3 className="text-gray-200 text-lg font-medium mb-4 mt-8" style={{ fontFamily: 'Georgia, "Times New Roman", serif' }}>
                        Planned Enhancements
                    </h3>
                    <p className="text-gray-300 leading-relaxed" style={{ lineHeight: '1.8' }}>
                        Future development priorities include expansion of the scenario library with historical case studies drawn from documented conflicts and tribunal judgments; integration with the ICRC IHL database for authoritative legal citations; collaborative scenario editing enabling multiple users to contribute to scenario development simultaneously; and assessment features that would allow instructors to evaluate student performance on standardized scenarios. User feedback from early adopters will inform prioritization of these and other enhancements.
                    </p>
                </section>

                {/* Conclusion */}
                <section className="mb-16">
                    <h2
                        className="text-gray-200 text-xl font-semibold mb-6 pb-2 border-b border-gray-800"
                        style={{ fontFamily: 'Georgia, "Times New Roman", serif' }}
                    >
                        Conclusion
                    </h2>
                    <p className="text-gray-300 leading-relaxed mb-6" style={{ lineHeight: '1.8' }}>
                        The effective application of International Humanitarian Law requires more than doctrinal knowledge; it demands the capacity to exercise legal judgment under conditions of uncertainty, time pressure, and competing operational imperatives. Traditional educational methods, while valuable for conveying foundational principles, cannot fully develop this capacity. Practical scenario-based training has historically been available only to military organizations with access to sophisticated simulation systems, leaving civilian educational institutions without adequate tools for experiential IHL learning.
                    </p>
                    <p className="text-gray-300 leading-relaxed mb-6" style={{ lineHeight: '1.8' }}>
                        IHL Wargame addresses this pedagogical gap by providing an accessible, interactive platform for scenario construction and structured legal analysis. It does not claim to replace authoritative legal judgment or professional military simulation systems, but rather to democratize access to practical IHL training tools. By enabling universities, humanitarian organizations, and research institutions to engage with realistic operational scenarios, the platform contributes to broader understanding of how legal principles translate into operational constraints—and ultimately to enhanced protection for those affected by armed conflict.
                    </p>
                    <p className="text-gray-300 leading-relaxed" style={{ lineHeight: '1.8' }}>
                        The platform is offered as a contribution to the IHL education community. Feedback from educators, practitioners, and researchers is welcomed and will inform ongoing development. Those interested in collaboration, institutional adoption, or contributing to the project are encouraged to make contact through the channels provided.
                    </p>
                </section>

                {/* References */}
                <section className="mb-16">
                    <h2
                        className="text-gray-200 text-xl font-semibold mb-6 pb-2 border-b border-gray-800"
                        style={{ fontFamily: 'Georgia, "Times New Roman", serif' }}
                    >
                        References and Legal Sources
                    </h2>

                    <h3 className="text-gray-200 text-base font-medium mb-4 mt-6" style={{ fontFamily: 'Georgia, "Times New Roman", serif' }}>
                        Primary Treaty Sources
                    </h3>
                    <ul className="text-gray-400 leading-relaxed space-y-2 ml-6" style={{ lineHeight: '1.7' }}>
                        <li>Geneva Convention (I) for the Amelioration of the Condition of the Wounded and Sick in Armed Forces in the Field (1949)</li>
                        <li>Geneva Convention (II) for the Amelioration of the Condition of Wounded, Sick and Shipwrecked Members of Armed Forces at Sea (1949)</li>
                        <li>Geneva Convention (III) relative to the Treatment of Prisoners of War (1949)</li>
                        <li>Geneva Convention (IV) relative to the Protection of Civilian Persons in Time of War (1949)</li>
                        <li>Protocol Additional to the Geneva Conventions of 12 August 1949, and relating to the Protection of Victims of International Armed Conflicts (Protocol I) (1977)</li>
                        <li>Protocol Additional to the Geneva Conventions of 12 August 1949, and relating to the Protection of Victims of Non-International Armed Conflicts (Protocol II) (1977)</li>
                        <li>Rome Statute of the International Criminal Court (1998)</li>
                    </ul>

                    <h3 className="text-gray-200 text-base font-medium mb-4 mt-8" style={{ fontFamily: 'Georgia, "Times New Roman", serif' }}>
                        Secondary Sources and Commentary
                    </h3>
                    <ul className="text-gray-400 leading-relaxed space-y-2 ml-6" style={{ lineHeight: '1.7' }}>
                        <li>International Committee of the Red Cross, <em>Customary International Humanitarian Law</em> (Cambridge University Press, 2005)</li>
                        <li>International Committee of the Red Cross, <em>Commentary on the Geneva Conventions</em> (Updated Commentary, 2016-present)</li>
                        <li>Yoram Dinstein, <em>The Conduct of Hostilities under the Law of International Armed Conflict</em> (Cambridge University Press, 3rd ed. 2016)</li>
                        <li>International Committee of the Red Cross, <em>How Does Law Protect in War?</em> (ICRC, 3rd ed. 2011)</li>
                    </ul>
                </section>

                {/* Citation */}
                <section className="mb-16">
                    <h2
                        className="text-gray-200 text-xl font-semibold mb-6 pb-2 border-b border-gray-800"
                        style={{ fontFamily: 'Georgia, "Times New Roman", serif' }}
                    >
                        Citation
                    </h2>
                    <div className="bg-[#111] rounded-lg px-6 py-5 border border-gray-800">
                        <p className="text-gray-400 text-sm leading-relaxed font-mono">
                            Orfali, K. (2026). <em>IHL Wargame: A Digital Pedagogical Framework for International Humanitarian Law Education</em> (Version 1.0) [Computer software].
                        </p>
                    </div>
                </section>

                {/* Footer */}
                <footer className="text-center pt-8 border-t border-gray-800">
                    <p className="text-gray-600 text-xs">
                        © 2026 Kalo Orfali. Code under Apache 2.0, learning content under CC BY 4.0.
                    </p>
                </footer>
            </main>
        </div>
    );
}

export default AboutPage;
