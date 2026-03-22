# Shared Payload Examples (Current Sources)

This document covers payload shapes for all data sources currently used and planned in this repository.

Notes:
- Examples are trimmed for readability.
- Some sections use WSDL-accurate structural examples where live payload samples were not captured in-session.

## Current Sources (Already Used By Ingest)

### 1) LegislationService: `GetLegislationIntroducedSince`
Request:
`GET /legislationservice.asmx/GetLegislationIntroducedSince?sinceDate=2025-01-01`

Example:
```xml
<Legislation>
  <Biennium>2025-26</Biennium>
  <BillId>2SHB 1170</BillId>
  <BillNumber>1170</BillNumber>
  <SubstituteVersion>2</SubstituteVersion>
  <EngrossedVersion>0</EngrossedVersion>
  <OriginalAgency>House</OriginalAgency>
  <Active>true</Active>
  <ShortDescription>AI content notices</ShortDescription>
  <IntroducedDate>2026-01-16T00:00:00</IntroducedDate>
  <CurrentStatus>
    <BillId>2SHB 1170</BillId>
    <HistoryLine>Minority; do not pass.</HistoryLine>
    <ActionDate>2026-01-16T00:00:00</ActionDate>
    <Status>H TEDVDP2S</Status>
  </CurrentStatus>
  <Sponsor>TEDV(Shavers)</Sponsor>
  <PrimeSponsorID>34050</PrimeSponsorID>
</Legislation>
```

### 2) LegislationService: `GetLegislation`
Request:
`GET /legislationservice.asmx/GetLegislation?biennium=2025-26&billNumber=5181`

Example:
```xml
<ArrayOfLegislation>
  <Legislation>
    <Biennium>2025-26</Biennium>
    <BillId>ESSB 5181</BillId>
    <BillNumber>5181</BillNumber>
    <SubstituteVersion>1</SubstituteVersion>
    <EngrossedVersion>1</EngrossedVersion>
    <OriginalAgency>Senate</OriginalAgency>
    <Active>true</Active>
    <ShortDescription>Parents rights in education</ShortDescription>
    <IntroducedDate>2025-01-23T00:00:00</IntroducedDate>
    <CurrentStatus>
      <ActionDate>2026-01-12T00:00:00</ActionDate>
      <Status>S Rules X</Status>
    </CurrentStatus>
  </Legislation>
</ArrayOfLegislation>
```

### 3) LegislationService: `GetCurrentStatus`
Request:
`GET /legislationservice.asmx/GetCurrentStatus?biennium=2025-26&billNumber=1022`

Shape example:
```xml
<LegislativeStatus>
  <BillId>SHB 1022</BillId>
  <HistoryLine>...</HistoryLine>
  <ActionDate>2026-01-12T00:00:00</ActionDate>
  <AmendedByOppositeBody>false</AmendedByOppositeBody>
  <PartialVeto>false</PartialVeto>
  <Veto>false</Veto>
  <AmendmentsExist>true</AmendmentsExist>
  <Status>H Rules R</Status>
</LegislativeStatus>
```

### 4) LegislationService: `GetLegislativeStatusChangesByBillId`
Request:
`GET /legislationservice.asmx/GetLegislativeStatusChangesByBillId?biennium=2025-26&billId=SHB%201022&beginDate=2025-01-01&endDate=2026-12-31`

Shape example:
```xml
<ArrayOfLegislativeStatus>
  <LegislativeStatus>
    <BillId>SHB 1022</BillId>
    <HistoryLine>First reading, referred to Housing.</HistoryLine>
    <ActionDate>2025-01-13T00:00:00</ActionDate>
    <Status>1st Reading</Status>
  </LegislativeStatus>
</ArrayOfLegislativeStatus>
```

### 5) LegislationService: `GetSponsors`
Request:
`GET /legislationservice.asmx/GetSponsors?biennium=2025-26&billId=HB%201022`

Example (legislator sponsors):
```xml
<ArrayOfSponsor>
  <Sponsor>
    <Id>34027</Id>
    <Name>Connors</Name>
    <LongName>Representative Connors</LongName>
    <Agency>House</Agency>
    <Acronym>CONN</Acronym>
    <Type>Primary</Type>
    <Order>0</Order>
    <FirstName>April</FirstName>
    <LastName>Connors</LastName>
  </Sponsor>
</ArrayOfSponsor>
```

Example (committee sponsor edge case):
```xml
<ArrayOfSponsor>
  <Sponsor>
    <Id>31633</Id>
    <Name>Housing</Name>
    <LongName>Housing</LongName>
    <Acronym>HOUS</Acronym>
    <Type>Primary</Type>
  </Sponsor>
</ArrayOfSponsor>
```

### 6) LegislationService: `GetRollCalls`
Request:
`GET /legislationservice.asmx/GetRollCalls?biennium=2025-26&billNumber=5855`

Example:
```xml
<ArrayOfRollCall>
  <RollCall>
    <Agency>Senate</Agency>
    <BillId>SSB 5855</BillId>
    <Biennium>2025-26</Biennium>
    <Motion>3rd Reading &amp; Final Passage</Motion>
    <SequenceNumber>6</SequenceNumber>
    <VoteDate>2026-01-28T00:00:00</VoteDate>
    <YeaVotes><Count>30</Count></YeaVotes>
    <NayVotes><Count>19</Count></NayVotes>
    <Votes>
      <Vote>
        <MemberId>34024</MemberId>
        <Name>Alvarado</Name>
        <VOte>Yea</VOte>
      </Vote>
    </Votes>
  </RollCall>
</ArrayOfRollCall>
```

### 7) LegislationService: `GetAmendmentsForBiennium`
Request:
`GET /legislationservice.asmx/GetAmendmentsForBiennium?biennium=2025-26&billNumber=1015`

Shape example:
```xml
<ArrayOfAmendment>
  <Amendment>
    <BillNumber>1015</BillNumber>
    <BillId>SHB 1015</BillId>
    <Name>1015-S AMH ...</Name>
    <Type>Floor</Type>
    <FloorNumber>2</FloorNumber>
    <SponsorName>...</SponsorName>
    <FloorActionDate>2025-04-27T00:00:00</FloorActionDate>
    <DocumentExists>true</DocumentExists>
    <PdfUrl>https://...</PdfUrl>
  </Amendment>
</ArrayOfAmendment>
```

### 8) LegislativeDocumentService: `GetDocuments`
Request:
`GET /legislativedocumentservice.asmx/GetDocuments?biennium=2025-26&namedLike=1022`

Shape example:
```xml
<ArrayOfLegislativeDocument>
  <LegislativeDocument>
    <Name>HB 1022</Name>
    <DocumentClass>Bill</DocumentClass>
    <HtmUrl>https://...</HtmUrl>
    <PdfUrl>https://...</PdfUrl>
  </LegislativeDocument>
</ArrayOfLegislativeDocument>
```

## Additional Sources (Now Implemented)

### 9) LegislationService: `GetLegislationGovernorSigned`
Request:
`GET /legislationservice.asmx/GetLegislationGovernorSigned?biennium=2025-26&agency=House`

Example:
```xml
<ArrayOfLegislationInfo>
  <LegislationInfo>
    <Biennium>2025-26</Biennium>
    <BillId>HB 1003</BillId>
    <BillNumber>1003</BillNumber>
    <OriginalAgency>House</OriginalAgency>
    <DisplayNumber>1003</DisplayNumber>
  </LegislationInfo>
</ArrayOfLegislationInfo>
```

### 10) LegislationService: `GetLegislationGovernorVeto`
Request:
`GET /legislationservice.asmx/GetLegislationGovernorVeto?biennium=2025-26&agency=House`

Example:
```xml
<ArrayOfLegislationInfo>
  <LegislationInfo>
    <Biennium>2025-26</Biennium>
    <BillId>E2SHB 1108</BillId>
    <BillNumber>1108</BillNumber>
    <SubstituteVersion>2</SubstituteVersion>
    <EngrossedVersion>1</EngrossedVersion>
    <DisplayNumber>1108-S2</DisplayNumber>
  </LegislationInfo>
</ArrayOfLegislationInfo>
```

### 11) LegislationService: `GetLegislationGovernorPartialVeto`
Request:
`GET /legislationservice.asmx/GetLegislationGovernorPartialVeto?biennium=2025-26&agency=House`

Shape example:
```xml
<ArrayOfLegislationInfo>
  <LegislationInfo>
    <Biennium>2025-26</Biennium>
    <BillId>...</BillId>
    <BillNumber>...</BillNumber>
    <DisplayNumber>...</DisplayNumber>
  </LegislationInfo>
</ArrayOfLegislationInfo>
```

### 12) LegislationService: `GetLegislationHistoricalRecapCategoriesByLegislationNumber`
Request:
`GET /legislationservice.asmx/GetLegislationHistoricalRecapCategoriesByLegislationNumber?biennium=2025-26&billNumber=1022&beginDate=2025-01-01&endDate=2026-12-31`

Example:
```xml
<ArrayOfLegislationRecapCategories>
  <LegislationRecapCategories>
    <BillNumber>1022</BillNumber>
    <HistoryText>First reading, referred to Housing.</HistoryText>
    <ActionDate>2025-01-13T00:00:00</ActionDate>
    <Category>1st Reading</Category>
    <Agency>House</Agency>
  </LegislationRecapCategories>
</ArrayOfLegislationRecapCategories>
```

### 13) LegislationService: `GetLegislativeStatusChangesByBillNumber` (reconciliation)
Request:
`GET /legislationservice.asmx/GetLegislativeStatusChangesByBillNumber?biennium=2025-26&billNumber=1014&beginDate=2025-01-01&endDate=2026-12-31`

Shape example:
```xml
<ArrayOfLegislativeStatus>
  <LegislativeStatus>
    <BillId>HB 1014</BillId>
    <HistoryLine>...</HistoryLine>
    <ActionDate>...</ActionDate>
    <Status>...</Status>
  </LegislativeStatus>
</ArrayOfLegislativeStatus>
```

### 14) LegislationService: `GetLegislativeStatusChangesByDateRange` (reconciliation)
Request:
`GET /legislationservice.asmx/GetLegislativeStatusChangesByDateRange?biennium=2025-26&beginDate=2026-01-01&endDate=2026-01-31`

Shape example:
```xml
<ArrayOfLegislativeStatus>
  <LegislativeStatus>
    <BillId>...</BillId>
    <ActionDate>...</ActionDate>
    <Status>...</Status>
    <HistoryLine>...</HistoryLine>
  </LegislativeStatus>
</ArrayOfLegislativeStatus>
```

### 15) SponsorService: `GetSponsors`
Request:
`GET /sponsorservice.asmx/GetSponsors?biennium=2025-26`

Example:
```xml
<ArrayOfMember>
  <Member>
    <Id>31526</Id>
    <Name>Peter Abbarno</Name>
    <LongName>Representative Abbarno</LongName>
    <Agency>House</Agency>
    <Acronym>ABBA</Acronym>
    <Party>R</Party>
    <District>20</District>
    <Phone>(360) 786-7896</Phone>
    <Email>Peter.Abbarno@leg.wa.gov</Email>
    <FirstName>Peter</FirstName>
    <LastName>Abbarno</LastName>
  </Member>
</ArrayOfMember>
```

### 16) SponsorService: `GetHouseSponsors` / `GetSenateSponsors`
Requests:
- `GET /sponsorservice.asmx/GetHouseSponsors?biennium=2025-26`
- `GET /sponsorservice.asmx/GetSenateSponsors?biennium=2025-26`

Shape example: same as `ArrayOfMember` above.

### 17) CommitteeService: `GetActiveCommittees`
Request:
`GET /committeeservice.asmx/GetActiveCommittees`

Example:
```xml
<ArrayOfCommittee>
  <Committee>
    <Id>31633</Id>
    <Name>Housing</Name>
    <LongName>House Committee on Housing</LongName>
    <Agency>House</Agency>
    <Acronym>HOUS</Acronym>
    <Phone>(360) 786-7258</Phone>
  </Committee>
</ArrayOfCommittee>
```

### 18) CommitteeService: `GetActiveCommitteeMembers`
Request:
`GET /committeeservice.asmx/GetActiveCommitteeMembers?agency=House&committeeName=Housing`

Shape example:
```xml
<ArrayOfMember>
  <Member>
    <Id>34024</Id>
    <Name>Emily Alvarado</Name>
    <Agency>House</Agency>
    <Acronym>ALVA</Acronym>
    <Party>D</Party>
    <District>34</District>
    <FirstName>Emily</FirstName>
    <LastName>Alvarado</LastName>
  </Member>
</ArrayOfMember>
```

### 19) CommitteeMeetingService: `GetCommitteeMeetings`
Request:
`GET /committeemeetingservice.asmx/GetCommitteeMeetings?beginDate=2026-01-01&endDate=2026-01-07`

Example:
```xml
<ArrayOfCommitteeMeeting>
  <CommitteeMeeting>
    <AgendaId>32332</AgendaId>
    <Agency>Other</Agency>
    <Committees>
      <Committee>
        <Id>21488</Id>
        <Name>Committee to Hear SAO Performance Audits</Name>
        <Acronym>I900</Acronym>
      </Committee>
    </Committees>
    <Date>2026-01-07T13:00:00</Date>
    <Cancelled>false</Cancelled>
    <RevisedDate>2025-12-31T13:46:58.123</RevisedDate>
    <CommitteeType>Full Committee</CommitteeType>
  </CommitteeMeeting>
</ArrayOfCommitteeMeeting>
```

### 20) CommitteeMeetingService: `GetRevisedCommitteeMeetings`
Request:
`GET /committeemeetingservice.asmx/GetRevisedCommitteeMeetings?changedSinceDate=2026-01-01`

Shape example: same `ArrayOfCommitteeMeeting` as above.

### 21) CommitteeMeetingService: `GetCommitteeMeetingItems`
Request:
`GET /committeemeetingservice.asmx/GetCommitteeMeetingItems?agendaId=<AgendaId>`

WSDL-accurate example:
```xml
<ArrayOfCommitteeMeetingItem>
  <CommitteeMeetingItem>
    <AgendaId>32332</AgendaId>
    <HearingType>Public</HearingType>
    <HearingTypeDescription>Public Hearing</HearingTypeDescription>
    <BillId>HB 1022</BillId>
  </CommitteeMeetingItem>
</ArrayOfCommitteeMeetingItem>
```

### 22) LegislationService: `GetHearings` (optional bill-scoped hearing fallback)
Request:
`GET /legislationservice.asmx/GetHearings?biennium=2025-26&billNumber=1022`

WSDL-accurate example:
```xml
<ArrayOfHearing>
  <Hearing>
    <BillId>SHB 1022</BillId>
    <Biennium>2025-26</Biennium>
    <CommitteeMeeting>
      <AgendaId>...</AgendaId>
      <Agency>House</Agency>
      <Date>...</Date>
      <CommitteeType>Full Committee</CommitteeType>
    </CommitteeMeeting>
    <HearingType>Public</HearingType>
    <HearingTypeDescription>Public Hearing</HearingTypeDescription>
  </Hearing>
</ArrayOfHearing>
```

### 23) LegislativeDocumentService: `GetDocumentClasses`
Request:
`GET /legislativedocumentservice.asmx/GetDocumentClasses`

WSDL shape: returns `ArrayOfAnyType` of class names.

Example:
```xml
<ArrayOfAnyType>
  <anyType>Bill</anyType>
  <anyType>Amendment</anyType>
  <anyType>Fiscal Note</anyType>
</ArrayOfAnyType>
```

### 24) LegislativeDocumentService: `GetDocumentsByClass`
Request:
`GET /legislativedocumentservice.asmx/GetDocumentsByClass?...`

WSDL shape: returns `ArrayOfLegislativeDocument` (same core shape as `GetDocuments`).

Example:
```xml
<ArrayOfLegislativeDocument>
  <LegislativeDocument>
    <Name>HB 1022</Name>
    <DocumentClass>Bill</DocumentClass>
    <HtmUrl>https://...</HtmUrl>
    <PdfUrl>https://...</PdfUrl>
  </LegislativeDocument>
</ArrayOfLegislativeDocument>
```

### 25) LegislativeDocumentService: `GetAllDocumentsByClass`
Request:
`GET /legislativedocumentservice.asmx/GetAllDocumentsByClass?biennium=2025-26&documentClass=Bills`

WSDL shape: returns `ArrayOfLegislativeDocument` (same core shape as `GetDocuments`), generally broader than `GetDocumentsByClass`.

Example:
```xml
<ArrayOfLegislativeDocument>
  <LegislativeDocument>
    <Name>1001</Name>
    <Class>Bills</Class>
    <BillId>HB 1001</BillId>
    <HtmUrl>http://lawfilesext.leg.wa.gov/biennium/2025-26/Htm/Bills/House Bills/1001.htm</HtmUrl>
    <PdfUrl>http://lawfilesext.leg.wa.gov/biennium/2025-26/Pdf/Bills/House Bills/1001.pdf</PdfUrl>
  </LegislativeDocument>
</ArrayOfLegislativeDocument>
```

## Source Services Summary
- `legislationservice.asmx`
- `legislativedocumentservice.asmx`
- `sponsorservice.asmx`
- `committeeservice.asmx`
- `committeemeetingservice.asmx`
