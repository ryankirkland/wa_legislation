# Legis: WA State Legislation Tracker (MVP)

This repository powers an informational application that keeps users informed about Washington state legislation and the people who introduce and vote on it. It ingests data from the WA Legislature web services into a local SQLite database, then presents that data in a Next.js application for browsing bills, sponsors, status history, amendments, roll-call votes, documents, and legislator activity.

## What it does
- Ingests bill metadata, status, sponsors (including primary/secondary), amendments, roll calls, votes, and documents from WA Legislature SOAP endpoints.
- Stores the normalized data in SQLite tables for fast querying.
- Provides a Next.js application to search bill families, filter by biennium/active status, and drill into bill timelines, variants, documents, amendments, and voting details.
- Provides legislator/committee/feed views and follow tracking in the application UI.

## Key entry points
- `ingest.py`: Pulls data from WA Legislature APIs, parses XML, and upserts into SQLite.
- `db.py`: Defines the SQLite schema and helper upsert functions.
- `next-app/`: Next.js application UI (App Router) for browsing bills, sponsors, status events, roll calls/votes, amendments, and documents.
- `helpers/`: Endpoint helpers and sample parsing scripts (invoked via `__main__`).

## Data sources
- WA Legislature web services (legislation + document SOAP endpoints) for bills, status changes, sponsors, roll calls, amendments, and documents.

## Data model notes
- Bill families are grouped by `(biennium, bill_number)` and can include multiple `bill_id` variants (e.g., HB/EHB/SSB).
- Roll calls reference the specific `bill_id` variant; the UI aggregates across variants when viewing a bill family.
- `ingest_issues` records missing data anomalies during ingestion (e.g., no roll calls or amendments).

## Local data
- `wa_leg.sqlite`: Primary SQLite database (generated/updated by ingestion).
- `wa_leg_sample.sqlite`: Sample database for development/testing.
- `requirements.txt`: Python dependencies for ingestion and Python API/pipeline utilities.

## Sample XML Output by Endpoint

# GetLegislation

<ArrayOfLegislation xmlns:xsd="http://www.w3.org/2001/XMLSchema" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns="http://WSLWebServices.leg.wa.gov/">
  <Legislation>
    <Biennium>2025-26</Biennium>
    <BillId>SB 5181</BillId>
    <BillNumber>5181</BillNumber>
    <SubstituteVersion>0</SubstituteVersion>
    <EngrossedVersion>0</EngrossedVersion>
    <ShortLegislationType>
      <ShortLegislationType>B</ShortLegislationType>
      <LongLegislationType>Bill</LongLegislationType>
    </ShortLegislationType>
    <OriginalAgency>Senate</OriginalAgency>
    <Active>false</Active>
    <StateFiscalNote>true</StateFiscalNote>
    <LocalFiscalNote>false</LocalFiscalNote>
    <Appropriations>false</Appropriations>
    <RequestedByGovernor>false</RequestedByGovernor>
    <RequestedByBudgetCommittee>false</RequestedByBudgetCommittee>
    <RequestedByDepartment>false</RequestedByDepartment>
    <RequestedByOther>false</RequestedByOther>
    <ShortDescription>Parents rights in education</ShortDescription>
    <Request>S-0199.4</Request>
    <IntroducedDate>2025-01-13T00:00:00</IntroducedDate>
    <CurrentStatus>
      <BillId>SB 5181</BillId>
      <HistoryLine>1st substitute bill substituted.</HistoryLine>
      <ActionDate>2025-02-05T00:00:00</ActionDate>
      <AmendedByOppositeBody>false</AmendedByOppositeBody>
      <PartialVeto>false</PartialVeto>
      <Veto>false</Veto>
      <AmendmentsExist>false</AmendmentsExist>
      <Status>S subst for</Status>
    </CurrentStatus>
    <Sponsor>(Wilson, C.)</Sponsor>
    <PrimeSponsorID>29090</PrimeSponsorID>
    <LongDescription>Amending the parents rights initiative to bring it into alignment with existing law.</LongDescription>
    <LegalTitle>AN ACT Relating to amending the parents rights initiative to bring it into alignment with existing law;</LegalTitle>
    <Companions/>
  </Legislation>
  <Legislation>
    <Biennium>2025-26</Biennium>
    <BillId>ESSB 5181</BillId>
    <BillNumber>5181</BillNumber>
    <SubstituteVersion>1</SubstituteVersion>
    <EngrossedVersion>1</EngrossedVersion>
    <ShortLegislationType>
      <ShortLegislationType>B</ShortLegislationType>
      <LongLegislationType>Bill</LongLegislationType>
    </ShortLegislationType>
    <OriginalAgency>Senate</OriginalAgency>
    <Active>true</Active>
    <StateFiscalNote>true</StateFiscalNote>
    <LocalFiscalNote>false</LocalFiscalNote>
    <Appropriations>false</Appropriations>
    <RequestedByGovernor>false</RequestedByGovernor>
    <RequestedByBudgetCommittee>false</RequestedByBudgetCommittee>
    <RequestedByDepartment>false</RequestedByDepartment>
    <RequestedByOther>false</RequestedByOther>
    <ShortDescription>Parents rights in education</ShortDescription>
    <Request>S-0722.2</Request>
    <IntroducedDate>2025-01-23T00:00:00</IntroducedDate>
    <CurrentStatus>
      <BillId>ESSB 5181</BillId>
      <HistoryLine>Senate Rules "X" file.</HistoryLine>
      <ActionDate>2026-01-12T00:00:00</ActionDate>
      <AmendedByOppositeBody>false</AmendedByOppositeBody>
      <PartialVeto>false</PartialVeto>
      <Veto>false</Veto>
      <AmendmentsExist>true</AmendmentsExist>
      <Status>S Rules X</Status>
    </CurrentStatus>
    <Sponsor>EDU(Wilson, C.)</Sponsor>
    <PrimeSponsorID>29090</PrimeSponsorID>
    <LongDescription>Amending the parents rights initiative to bring it into alignment with existing law.</LongDescription>
    <LegalTitle>AN ACT Relating to amending the parents rights initiative to bring it into alignment with existing law;</LegalTitle>
    <Companions/>
  </Legislation>
  <Legislation>
    <Biennium>2025-26</Biennium>
    <BillId>SSB 5181</BillId>
    <BillNumber>5181</BillNumber>
    <SubstituteVersion>1</SubstituteVersion>
    <EngrossedVersion>0</EngrossedVersion>
    <ShortLegislationType>
      <ShortLegislationType>B</ShortLegislationType>
      <LongLegislationType>Bill</LongLegislationType>
    </ShortLegislationType>
    <OriginalAgency>Senate</OriginalAgency>
    <Active>false</Active>
    <StateFiscalNote>true</StateFiscalNote>
    <LocalFiscalNote>false</LocalFiscalNote>
    <Appropriations>false</Appropriations>
    <RequestedByGovernor>false</RequestedByGovernor>
    <RequestedByBudgetCommittee>false</RequestedByBudgetCommittee>
    <RequestedByDepartment>false</RequestedByDepartment>
    <RequestedByOther>false</RequestedByOther>
    <ShortDescription>Parents rights in education</ShortDescription>
    <IntroducedDate>2025-01-23T00:00:00</IntroducedDate>
    <CurrentStatus>
      <BillId>SSB 5181</BillId>
      <ActionDate>0001-01-01T00:00:00</ActionDate>
      <AmendedByOppositeBody>false</AmendedByOppositeBody>
      <PartialVeto>false</PartialVeto>
      <Veto>false</Veto>
      <AmendmentsExist>false</AmendmentsExist>
      <Status>S subst for</Status>
    </CurrentStatus>
    <Sponsor>EDU(Wilson, C.)</Sponsor>
    <PrimeSponsorID>29090</PrimeSponsorID>
    <LongDescription>Amending the parents rights initiative to bring it into alignment with existing law.</LongDescription>
    <LegalTitle>AN ACT Relating to amending the parents rights initiative to bring it into alignment with existing law;</LegalTitle>
    <Companions/>
  </Legislation>
</ArrayOfLegislation>

# GetSponsor

<ArrayOfSponsor xmlns:xsd="http://www.w3.org/2001/XMLSchema" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns="http://WSLWebServices.leg.wa.gov/">
  <Sponsor>
    <Id>34050</Id>
    <Name>Shavers</Name>
    <LongName>Representative Shavers</LongName>
    <Agency>House</Agency>
    <Acronym>SHAV</Acronym>
    <Type>Primary</Type>
    <Order>0</Order>
    <Phone>(360) 786-7884</Phone>
    <Email>Clyde.Shavers@leg.wa.gov</Email>
    <FirstName>Clyde</FirstName>
    <LastName>Shavers</LastName>
  </Sponsor>
  <Sponsor>
    <Id>31530</Id>
    <Name>Taylor</Name>
    <LongName>Representative Taylor</LongName>
    <Agency>House</Agency>
    <Acronym>TAYL</Acronym>
    <Type>Secondary</Type>
    <Order>1</Order>
    <Phone>(360) 786-7898</Phone>
    <Email>Jamila.Taylor@leg.wa.gov</Email>
    <FirstName>Jamila</FirstName>
    <LastName>Taylor</LastName>
  </Sponsor>
  <Sponsor>
    <Id>15736</Id>
    <Name>Ryu</Name>
    <LongName>Representative Ryu</LongName>
    <Agency>House</Agency>
    <Acronym>RYUC</Acronym>
    <Type>Secondary</Type>
    <Order>2</Order>
    <Phone>(360) 786-7880</Phone>
    <Email>cindy.ryu@leg.wa.gov</Email>
    <FirstName>Cindy</FirstName>
    <LastName>Ryu</LastName>
  </Sponsor>
  <Sponsor>
    <Id>30127</Id>
    <Name>Ramel</Name>
    <LongName>Representative Ramel</LongName>
    <Agency>House</Agency>
    <Acronym>RAME</Acronym>
    <Type>Secondary</Type>
    <Order>3</Order>
    <Phone>(360) 786-7970</Phone>
    <Email>alex.ramel@leg.wa.gov</Email>
    <FirstName>Alex</FirstName>
    <LastName>Ramel</LastName>
  </Sponsor>
  <Sponsor>
    <Id>31542</Id>
    <Name>Fosse</Name>
    <LongName>Representative Fosse</LongName>
    <Agency>House</Agency>
    <Acronym>FOSS</Acronym>
    <Type>Secondary</Type>
    <Order>4</Order>
    <Phone>(360) 786-7864</Phone>
    <Email>Mary.Fosse@leg.wa.gov</Email>
    <FirstName>Mary</FirstName>
    <LastName>Fosse</LastName>
  </Sponsor>
  <Sponsor>
    <Id>16462</Id>
    <Name>Wylie</Name>
    <LongName>Representative Wylie</LongName>
    <Agency>House</Agency>
    <Acronym>WYLI</Acronym>
    <Type>Secondary</Type>
    <Order>5</Order>
    <Phone>(360) 786-7924</Phone>
    <Email>sharon.wylie@leg.wa.gov</Email>
    <FirstName>Sharon</FirstName>
    <LastName>Wylie</LastName>
  </Sponsor>
  <Sponsor>
    <Id>16596</Id>
    <Name>Pollet</Name>
    <LongName>Representative Pollet</LongName>
    <Agency>House</Agency>
    <Acronym>POLL</Acronym>
    <Type>Secondary</Type>
    <Order>6</Order>
    <Phone>(360) 786-7886</Phone>
    <Email>gerry.pollet@leg.wa.gov</Email>
    <FirstName>Gerry</FirstName>
    <LastName>Pollet</LastName>
  </Sponsor>
  <Sponsor>
    <Id>9207</Id>
    <Name>Ormsby</Name>
    <LongName>Representative Ormsby</LongName>
    <Agency>House</Agency>
    <Acronym>ORMS</Acronym>
    <Type>Secondary</Type>
    <Order>7</Order>
    <Phone>(360) 786-7946</Phone>
    <Email>timm.ormsby@leg.wa.gov</Email>
    <FirstName>Timm</FirstName>
    <LastName>Ormsby</LastName>
  </Sponsor>
  <Sponsor>
    <Id>35429</Id>
    <Name>Hill</Name>
    <LongName>Representative Hill</LongName>
    <Agency>House</Agency>
    <Acronym>HILL</Acronym>
    <Type>Secondary</Type>
    <Order>8</Order>
    <Phone>(360) 786-7888</Phone>
    <Email>Natasha.Hill@leg.wa.gov</Email>
    <FirstName>Natasha</FirstName>
    <LastName>Hill</LastName>
  </Sponsor>
</ArrayOfSponsor>

# GetLegislationIntroducedSince - returns list of XML similar to the below for each bill

<Legislation xmlns="http://WSLWebServices.leg.wa.gov/" xmlns:xsd="http://www.w3.org/2001/XMLSchema" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
    <Biennium>2025-26</Biennium>
    <BillId>2SHB 1170</BillId>
    <BillNumber>1170</BillNumber>
    <SubstituteVersion>2</SubstituteVersion>
    <EngrossedVersion>0</EngrossedVersion>
    <ShortLegislationType>
      <ShortLegislationType>B</ShortLegislationType>
      <LongLegislationType>Bill</LongLegislationType>
    </ShortLegislationType>
    <OriginalAgency>House</OriginalAgency>
    <Active>true</Active>
    <StateFiscalNote>false</StateFiscalNote>
    <LocalFiscalNote>false</LocalFiscalNote>
    <Appropriations>false</Appropriations>
    <RequestedByGovernor>false</RequestedByGovernor>
    <RequestedByBudgetCommittee>false</RequestedByBudgetCommittee>
    <RequestedByDepartment>false</RequestedByDepartment>
    <RequestedByOther>false</RequestedByOther>
    <ShortDescription>AI content notices</ShortDescription>
    <Request>H-3014.1</Request>
    <IntroducedDate>2026-01-16T00:00:00</IntroducedDate>
    <CurrentStatus>
      <BillId>2SHB 1170</BillId>
      <HistoryLine>Minority; do not pass.</HistoryLine>
      <ActionDate>2026-01-16T00:00:00</ActionDate>
      <AmendedByOppositeBody>false</AmendedByOppositeBody>
      <PartialVeto>false</PartialVeto>
      <Veto>false</Veto>
      <AmendmentsExist>false</AmendmentsExist>
      <Status>H TEDVDP2S</Status>
    </CurrentStatus>
    <Sponsor>TEDV(Shavers)</Sponsor>
    <PrimeSponsorID>34050</PrimeSponsorID>
    <LongDescription>Informing users when content is developed or modified by artificial intelligence.</LongDescription>
    <LegalTitle>AN ACT Relating to informing users when content is developed or modified by artificial intelligence;</LegalTitle>
    <Companions/>
  </Legislation>

# GetRollCalls (Votes)

<ArrayOfRollCall xmlns:xsd="http://www.w3.org/2001/XMLSchema" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns="http://WSLWebServices.leg.wa.gov/">
  <RollCall>
    <Agency>Senate</Agency>
    <BillId>SSB 5855</BillId>
    <Biennium>2025-26</Biennium>
    <Motion>3rd Reading &amp; Final Passage</Motion>
    <SequenceNumber>6</SequenceNumber>
    <VoteDate>2026-01-28T00:00:00</VoteDate>
    <YeaVotes>
      <Count>30</Count>
      <MembersVoting>Alvarado, Bateman, Chapman, Cleveland, Conway, Cortes, Dhingra, Frame, Hansen, Hasegawa, Hunt, Kauffman, Krishnadasan, Liias, Lovelett, Lovick, Nobles, Orwall, Pedersen, Riccelli, Robinson, Saldaña, Salomon, Shewmake, Slatter, Stanford, Trudeau, Valdez, Wellman, Wilson, C.</MembersVoting>
    </YeaVotes>
    <NayVotes>
      <Count>19</Count>
      <MembersVoting>Boehnke, Braun, Christian, Dozier, Fortunato, Gildon, Goehner, Harris, Holy, King, MacEwen, McCune, Muzzall, Schoesler, Short, Torres, Wagoner, Warnick, Wilson, J.</MembersVoting>
    </NayVotes>
    <AbsentVotes>
      <Count>0</Count>
      <MembersVoting/>
    </AbsentVotes>
    <ExcusedVotes>
      <Count>0</Count>
      <MembersVoting/>
    </ExcusedVotes>
    <Votes>
      <Vote>
        <MemberId>34024</MemberId>
        <Name>Alvarado</Name>
        <VOte>Yea</VOte>
      </Vote>
      <Vote>
        <MemberId>17117</MemberId>
        <Name>Bateman</Name>
        <VOte>Yea</VOte>
      </Vote>
      <Vote>
        <MemberId>29094</MemberId>
        <Name>Boehnke</Name>
        <VOte>Nay</VOte>
      </Vote>
      <Vote>
        <MemberId>17289</MemberId>
        <Name>Braun</Name>
        <VOte>Nay</VOte>
      </Vote>
      <Vote>
        <MemberId>26176</MemberId>
        <Name>Chapman</Name>
        <VOte>Yea</VOte>
      </Vote>
      <Vote>
        <MemberId>18458</MemberId>
        <Name>Christian</Name>
        <VOte>Nay</VOte>
      </Vote>
      <Vote>
        <MemberId>17294</MemberId>
        <Name>Cleveland</Name>
        <VOte>Yea</VOte>
      </Vote>
      <Vote>
        <MemberId>972</MemberId>
        <Name>Conway</Name>
        <VOte>Yea</VOte>
      </Vote>
      <Vote>
        <MemberId>35473</MemberId>
        <Name>Cortes</Name>
        <VOte>Yea</VOte>
      </Vote>
      <Vote>
        <MemberId>28022</MemberId>
        <Name>Dhingra</Name>
        <VOte>Yea</VOte>
      </Vote>
      <Vote>
        <MemberId>31535</MemberId>
        <Name>Dozier</Name>
        <VOte>Nay</VOte>
      </Vote>
      <Vote>
        <MemberId>3474</MemberId>
        <Name>Fortunato</Name>
        <VOte>Nay</VOte>
      </Vote>
      <Vote>
        <MemberId>23902</MemberId>
        <Name>Frame</Name>
        <VOte>Yea</VOte>
      </Vote>
      <Vote>
        <MemberId>29101</MemberId>
        <Name>Gildon</Name>
        <VOte>Nay</VOte>
      </Vote>
      <Vote>
        <MemberId>29096</MemberId>
        <Name>Goehner</Name>
        <VOte>Nay</VOte>
      </Vote>
      <Vote>
        <MemberId>16499</MemberId>
        <Name>Hansen</Name>
        <VOte>Yea</VOte>
      </Vote>
      <Vote>
        <MemberId>15813</MemberId>
        <Name>Harris</Name>
        <VOte>Nay</VOte>
      </Vote>
      <Vote>
        <MemberId>10030</MemberId>
        <Name>Hasegawa</Name>
        <VOte>Yea</VOte>
      </Vote>
      <Vote>
        <MemberId>17223</MemberId>
        <Name>Holy</Name>
        <VOte>Nay</VOte>
      </Vote>
      <Vote>
        <MemberId>35410</MemberId>
        <Name>Hunt</Name>
        <VOte>Yea</VOte>
      </Vote>
      <Vote>
        <MemberId>12073</MemberId>
        <Name>Kauffman</Name>
        <VOte>Yea</VOte>
      </Vote>
      <Vote>
        <MemberId>13199</MemberId>
        <Name>King</Name>
        <VOte>Nay</VOte>
      </Vote>
      <Vote>
        <MemberId>35470</MemberId>
        <Name>Krishnadasan</Name>
        <VOte>Yea</VOte>
      </Vote>
      <Vote>
        <MemberId>13546</MemberId>
        <Name>Liias</Name>
        <VOte>Yea</VOte>
      </Vote>
      <Vote>
        <MemberId>29548</MemberId>
        <Name>Lovelett</Name>
        <VOte>Yea</VOte>
      </Vote>
      <Vote>
        <MemberId>3476</MemberId>
        <Name>Lovick</Name>
        <VOte>Yea</VOte>
      </Vote>
      <Vote>
        <MemberId>17221</MemberId>
        <Name>MacEwen</Name>
        <VOte>Nay</VOte>
      </Vote>
      <Vote>
        <MemberId>2584</MemberId>
        <Name>McCune</Name>
        <VOte>Nay</VOte>
      </Vote>
      <Vote>
        <MemberId>29908</MemberId>
        <Name>Muzzall</Name>
        <VOte>Nay</VOte>
      </Vote>
      <Vote>
        <MemberId>31536</MemberId>
        <Name>Nobles</Name>
        <VOte>Yea</VOte>
      </Vote>
      <Vote>
        <MemberId>14205</MemberId>
        <Name>Orwall</Name>
        <VOte>Yea</VOte>
      </Vote>
      <Vote>
        <MemberId>12002</MemberId>
        <Name>Pedersen</Name>
        <VOte>Yea</VOte>
      </Vote>
      <Vote>
        <MemberId>15706</MemberId>
        <Name>Riccelli</Name>
        <VOte>Yea</VOte>
      </Vote>
      <Vote>
        <MemberId>18265</MemberId>
        <Name>Robinson</Name>
        <VOte>Yea</VOte>
      </Vote>
      <Vote>
        <MemberId>27290</MemberId>
        <Name>Saldaña</Name>
        <VOte>Yea</VOte>
      </Vote>
      <Vote>
        <MemberId>29089</MemberId>
        <Name>Salomon</Name>
        <VOte>Yea</VOte>
      </Vote>
      <Vote>
        <MemberId>652</MemberId>
        <Name>Schoesler</Name>
        <VOte>Nay</VOte>
      </Vote>
      <Vote>
        <MemberId>29108</MemberId>
        <Name>Shewmake</Name>
        <VOte>Yea</VOte>
      </Vote>
      <Vote>
        <MemberId>11952</MemberId>
        <Name>Short</Name>
        <VOte>Nay</VOte>
      </Vote>
      <Vote>
        <MemberId>27504</MemberId>
        <Name>Slatter</Name>
        <VOte>Yea</VOte>
      </Vote>
      <Vote>
        <MemberId>15809</MemberId>
        <Name>Stanford</Name>
        <VOte>Yea</VOte>
      </Vote>
      <Vote>
        <MemberId>34047</MemberId>
        <Name>Torres</Name>
        <VOte>Nay</VOte>
      </Vote>
      <Vote>
        <MemberId>20732</MemberId>
        <Name>Trudeau</Name>
        <VOte>Yea</VOte>
      </Vote>
      <Vote>
        <MemberId>27975</MemberId>
        <Name>Valdez</Name>
        <VOte>Yea</VOte>
      </Vote>
      <Vote>
        <MemberId>28317</MemberId>
        <Name>Wagoner</Name>
        <VOte>Nay</VOte>
      </Vote>
      <Vote>
        <MemberId>12084</MemberId>
        <Name>Warnick</Name>
        <VOte>Nay</VOte>
      </Vote>
      <Vote>
        <MemberId>27211</MemberId>
        <Name>Wellman</Name>
        <VOte>Yea</VOte>
      </Vote>
      <Vote>
        <MemberId>29090</MemberId>
        <Name>Wilson, C.</Name>
        <VOte>Yea</VOte>
      </Vote>
      <Vote>
        <MemberId>31537</MemberId>
        <Name>Wilson, J.</Name>
        <VOte>Nay</VOte>
      </Vote>
    </Votes>
  </RollCall>
</ArrayOfRollCall>
